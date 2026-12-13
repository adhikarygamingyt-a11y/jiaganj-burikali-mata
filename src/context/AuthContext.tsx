import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getSessionWithKind,
  processPendingFirebaseRedirect,
  supabase,
  type AuthKind,
} from '@/lib/supabase';

export type UserRole = 'user' | 'admin' | 'owner' | 'temple_staff';
export interface Profile {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  role: UserRole;
  status: 'active' | 'inactive';
  created_at: string;
  last_login_at: string | null;
  providers?: string[];
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  authKind: AuthKind | null;
  loading: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function deviceType(): 'mobile' | 'tablet' | 'desktop' {
  const width = window.innerWidth;
  return width < 640 ? 'mobile' : width < 1024 ? 'tablet' : 'desktop';
}

function browserName(): string {
  const ua = navigator.userAgent;
  if (ua.includes('Edg')) return 'Edge';
  if (ua.includes('Chrome')) return 'Chrome';
  if (ua.includes('Firefox')) return 'Firefox';
  if (ua.includes('Safari')) return 'Safari';
  return 'Other';
}

function osName(): string {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS/.test(ua)) return 'macOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}

async function recordLogin(currentUser: User) {
  let location = 'Unknown';
  let ip = 'Unknown';
  try {
    const response = await fetch('https://ipapi.co/json/');
    if (response.ok) {
      const data = (await response.json()) as { city?: string; country_name?: string; ip?: string };
      location = [data.city, data.country_name].filter(Boolean).join(', ') || location;
      ip = data.ip || ip;
    }
  } catch {
    /* metadata is best effort */
  }
  await supabase.from('login_history').insert({
    user_id: currentUser.id,
    device_type: deviceType(),
    browser: browserName(),
    os: osName(),
    location,
    ip,
  });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [authKind, setAuthKind] = useState<AuthKind | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (currentUser: User | null, currentKind?: AuthKind | null) => {
    if (!currentUser) {
      setProfile(null);
      setAuthKind(null);
      return;
    }
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (currentKind !== undefined) {
      setAuthKind(currentKind);
    }
    if (data) {
      setProfile(data as Profile);
    } else {
      setProfile({
        id: currentUser.id,
        email: currentUser.email ?? '',
        full_name: currentUser.user_metadata?.full_name ?? null,
        avatar_url: currentUser.user_metadata?.avatar_url ?? null,
        role: 'user',
        status: 'active',
        created_at: new Date().toISOString(),
        last_login_at: null,
      });
    }
  };

  useEffect(() => {
    let mounted = true;
    void (async () => {
      await processPendingFirebaseRedirect().catch(() => false);
      const { session, authKind: kind } = await getSessionWithKind();
      if (!mounted) return;
      setUser(session?.user ?? null);
      setAuthKind(kind);
      await loadProfile(session?.user ?? null, kind);
      if (mounted) setLoading(false);
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((event, session: Session | null) => {
      void (async () => {
        if (!session?.user) {
          setUser(null);
          setProfile(null);
          setAuthKind(null);
          return;
        }
        const info = await getSessionWithKind();
        if (!mounted) return;
        setUser(session.user);
        setAuthKind(info.authKind);
        await loadProfile(session.user, info.authKind);
        if (event === 'SIGNED_IN' && session.user) await recordLogin(session.user);
      })();
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authKind,
        loading,
        signOut: async () => {
          await supabase.auth.signOut();
          setUser(null);
          setProfile(null);
          setAuthKind(null);
        },
        refreshProfile: async () => {
          const info = await getSessionWithKind();
          await loadProfile(user, info.authKind);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
