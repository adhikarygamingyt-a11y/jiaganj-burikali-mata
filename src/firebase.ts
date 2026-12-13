import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  inMemoryPersistence,
  initializeAuth,
  FacebookAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type AuthProvider,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  deleteDoc,
  collection,
  getDocs,
  query,
  where,
  limit,
  onSnapshot,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = initializeAuth(app, {
  persistence: [browserLocalPersistence, inMemoryPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');
facebookProvider.addScope('public_profile');

export const appleProvider = new OAuthProvider('apple.com');
appleProvider.addScope('email');
appleProvider.addScope('name');

export const isFirebaseConfigured = Boolean(
  firebaseConfig?.projectId && firebaseConfig?.apiKey && firebaseConfig?.firestoreDatabaseId
);

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testConnection(): Promise<boolean> {
  if (connectionTested) return true;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return false;
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export type FirebaseSocialProvider = 'google' | 'facebook' | 'apple';

function mapProviderLabel(provider: FirebaseSocialProvider): string {
  if (provider === 'facebook') return 'Facebook';
  if (provider === 'apple') return 'Apple';
  return 'Google';
}

function getProviderInstance(provider: FirebaseSocialProvider): AuthProvider {
  if (provider === 'facebook') return facebookProvider;
  if (provider === 'apple') return appleProvider;
  return googleProvider;
}

async function signInWithProviderPopupOrRedirect(provider: FirebaseSocialProvider): Promise<{
  user: FirebaseUser;
  idToken: string;
  provider: FirebaseSocialProvider;
}> {
  const instance = getProviderInstance(provider);
  const label = mapProviderLabel(provider);
  try {
    const credential = await signInWithPopup(auth, instance);
    const idToken = await credential.user.getIdToken();
    return { user: credential.user, idToken, provider };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, instance);
      throw new Error(`OAUTH_REDIRECT_INITIATED:${provider}`);
    }
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        `${label} Sign-In is not enabled in Firebase Authentication yet. Enable the ${label} provider in Firebase Console (or configure server ${label} OAuth credentials).`
      );
    }
    throw err;
  }
}

export async function signInWithGoogleFirebase(): Promise<{
  user: FirebaseUser;
  idToken: string;
  provider: FirebaseSocialProvider;
}> {
  return signInWithProviderPopupOrRedirect('google');
}

export async function signInWithFacebookFirebase(): Promise<{
  user: FirebaseUser;
  idToken: string;
  provider: FirebaseSocialProvider;
}> {
  return signInWithProviderPopupOrRedirect('facebook');
}

export async function signInWithAppleFirebase(): Promise<{
  user: FirebaseUser;
  idToken: string;
  provider: FirebaseSocialProvider;
}> {
  return signInWithProviderPopupOrRedirect('apple');
}

export async function consumeFirebaseRedirectResult(): Promise<{
  user: FirebaseUser;
  idToken: string;
  provider: FirebaseSocialProvider;
} | null> {
  try {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    const providerId = result.providerId || result.user.providerData?.[0]?.providerId || '';
    const provider: FirebaseSocialProvider = providerId.includes('facebook')
      ? 'facebook'
      : providerId.includes('apple')
        ? 'apple'
        : 'google';
    const idToken = await result.user.getIdToken();
    return { user: result.user, idToken, provider };
  } catch {
    return null;
  }
}

export async function signOutFirebase(): Promise<void> {
  await firebaseSignOut(auth).catch(() => {});
}

// OAuth sign-in sync strictly persists regular devotee user records only.
export async function syncFirebaseUserRecords(firebaseUser: FirebaseUser): Promise<void> {
  if (!firebaseUser.uid) return;
  const uid = firebaseUser.uid;
  const userRef = doc(db, 'users', uid);
  const privateRef = doc(db, 'users', uid, 'private', 'info');
  try {
    const existingSnap = await getDoc(userRef);
    const batch = writeBatch(db);
    if (!existingSnap.exists()) {
      batch.set(userRef, {
        uid,
        displayName: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Devotee').slice(0, 120),
        ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 600) } : {}),
        role: 'user',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(privateRef, {
        uid,
        email: (firebaseUser.email || '').slice(0, 160),
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        displayName: (firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Devotee').slice(0, 120),
        ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 600) } : {}),
        updatedAt: serverTimestamp(),
      });
      batch.set(
        privateRef,
        {
          uid,
          email: (firebaseUser.email || '').slice(0, 160),
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    await batch.commit();
  } catch (error) {
    const errInfo = {
      error: error instanceof Error ? error.message : String(error),
      operationType: OperationType.WRITE,
      path: `users/${uid}`,
    };
    console.warn('Firestore user sync warning:', JSON.stringify(errInfo));
  }
}

export async function syncSiteConfigToFirestore(configObj: Record<string, unknown>): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = 'site_config/1';
  try {
    await setDoc(doc(db, 'site_config', '1'), {
      id: 1,
      config: configObj,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncSiteLogoToFirestore(data: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = 'site_logo/1';
  try {
    await setDoc(doc(db, 'site_logo', '1'), {
      id: 1,
      data,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFestivalSettingsToFirestore(settings: {
  autoUpdateEnabled: boolean;
  bannerVisible: boolean;
  aiEnrichmentEnabled: boolean;
  customAnnouncement?: string;
  specialAnnouncement?: string;
  lastSyncedAt?: string | null;
  lastSyncSource?: string | null;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = 'festival_settings/1';
  try {
    await setDoc(doc(db, 'festival_settings', '1'), {
      id: 1,
      autoUpdateEnabled: settings.autoUpdateEnabled,
      bannerVisible: settings.bannerVisible,
      aiEnrichmentEnabled: settings.aiEnrichmentEnabled,
      customAnnouncement: (settings.customAnnouncement || '').slice(0, 500),
      specialAnnouncement: (settings.specialAnnouncement || '').slice(0, 1000),
      ...(settings.lastSyncedAt ? { lastSyncedAt: settings.lastSyncedAt } : {}),
      ...(settings.lastSyncSource ? { lastSyncSource: settings.lastSyncSource } : {}),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFestivalOverrideToFirestore(override: {
  id: string;
  festivalKey: string;
  titleBn: string;
  titleEn: string;
  date: string;
  pujaTimeIst?: string;
  tithiBn?: string;
  pakshaBn?: string;
  category: string;
  customMessage?: string;
  isManualOverride: boolean;
  locked: boolean;
  visible: boolean;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const cleanId = override.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'override';
  const path = `festival_overrides/${cleanId}`;
  try {
    const ref = doc(db, 'festival_overrides', cleanId);
    const snap = await getDoc(ref);
    const payload = {
      id: cleanId,
      festivalKey: override.festivalKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || cleanId,
      titleBn: override.titleBn.slice(0, 160),
      titleEn: override.titleEn.slice(0, 160),
      date: override.date,
      pujaTimeIst: (override.pujaTimeIst || '').slice(0, 32),
      tithiBn: (override.tithiBn || '').slice(0, 120),
      pakshaBn: (override.pakshaBn || '').slice(0, 60),
      category: override.category,
      customMessage: (override.customMessage || '').slice(0, 600),
      isManualOverride: Boolean(override.isManualOverride),
      locked: Boolean(override.locked),
      visible: Boolean(override.visible),
      createdBy: snap.exists() ? (snap.data()?.createdBy || uid) : uid,
      createdAt: snap.exists() ? (snap.data()?.createdAt || serverTimestamp()) : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteFestivalOverrideFromFirestore(id: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) return;
  const path = `festival_overrides/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'festival_overrides', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchPublicFestivalSettingsFromFirestore(): Promise<{
  autoUpdateEnabled?: boolean;
  bannerVisible?: boolean;
  customAnnouncement?: string;
  specialAnnouncement?: string;
} | null> {
  try {
    const snap = await getDoc(doc(db, 'festival_settings', '1'));
    if (!snap.exists()) return null;
    return snap.data() as {
      autoUpdateEnabled?: boolean;
      bannerVisible?: boolean;
      customAnnouncement?: string;
      specialAnnouncement?: string;
    };
  } catch {
    return null;
  }
}

export function subscribePublicFestivalOverrides(
  onData: (rows: Record<string, unknown>[]) => void
): () => void {
  const q = query(
    collection(db, 'festival_overrides'),
    where('visible', '==', true),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      onData(snapshot.docs.map((d) => ({ ...d.data(), id: d.id })));
    },
    (error) => {
      console.warn('Festival overrides listener info:', error.message);
    }
  );
}

export async function fetchPublishedGalleryFromFirestore(): Promise<Record<string, unknown>[]> {
  try {
    const q = query(collection(db, 'gallery'), where('published', '==', true), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data());
  } catch {
    return [];
  }
}

export async function syncDonationSettingsToFirestore(settings: {
  enabled: boolean;
  upiId: string;
  payeeName: string;
  description: string;
  customQrDataUrl?: string | null;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const path = 'donation_settings/1';
  try {
    await setDoc(doc(db, 'donation_settings', '1'), {
      id: 1,
      enabled: Boolean(settings.enabled),
      upiId: settings.upiId.slice(0, 120),
      payeeName: settings.payeeName.slice(0, 80),
      description: settings.description.slice(0, 120),
      ...(settings.customQrDataUrl ? { customQrDataUrl: settings.customQrDataUrl.slice(0, 500000) } : { customQrDataUrl: null }),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncDonationRecordToFirestore(rec: {
  id: string;
  referenceCode: string;
  donorName: string;
  donorPhone?: string;
  donorEmail?: string;
  amount: number;
  utr: string;
  paymentApp: string;
  donorNote?: string;
  status: string;
  adminNote?: string;
  rejectionReason?: string;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const cleanId = rec.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) return;
  const path = `donations/${cleanId}`;
  try {
    const ref = doc(db, 'donations', cleanId);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        id: cleanId,
        referenceCode: rec.referenceCode.slice(0, 40),
        donorName: rec.donorName.slice(0, 80),
        donorPhone: (rec.donorPhone || '').slice(0, 24),
        donorEmail: (rec.donorEmail || '').slice(0, 120),
        amount: rec.amount,
        utr: rec.utr.slice(0, 35),
        paymentApp: rec.paymentApp,
        donorNote: (rec.donorNote || '').slice(0, 240),
        status: rec.status,
        adminNote: (rec.adminNote || '').slice(0, 300),
        rejectionReason: (rec.rejectionReason || '').slice(0, 300),
        verifiedBy: rec.verifiedBy ?? null,
        verifiedAt: rec.verifiedAt ?? null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        ref,
        {
          id: cleanId,
          referenceCode: snap.data()?.referenceCode || rec.referenceCode.slice(0, 40),
          donorName: snap.data()?.donorName || rec.donorName.slice(0, 80),
          donorPhone: snap.data()?.donorPhone ?? (rec.donorPhone || '').slice(0, 24),
          donorEmail: snap.data()?.donorEmail ?? (rec.donorEmail || '').slice(0, 120),
          amount: snap.data()?.amount ?? rec.amount,
          utr: snap.data()?.utr || rec.utr.slice(0, 35),
          paymentApp: snap.data()?.paymentApp || rec.paymentApp,
          donorNote: snap.data()?.donorNote ?? (rec.donorNote || '').slice(0, 240),
          status: rec.status,
          adminNote: (rec.adminNote || '').slice(0, 300),
          rejectionReason: (rec.rejectionReason || '').slice(0, 300),
          verifiedBy: rec.verifiedBy ?? null,
          verifiedAt: rec.verifiedAt ?? null,
          createdAt: snap.data()?.createdAt || serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDonationRecordFromFirestore(id: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) return;
  const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!cleanId) return;
  const path = `donations/${cleanId}`;
  try {
    await deleteDoc(doc(db, 'donations', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

