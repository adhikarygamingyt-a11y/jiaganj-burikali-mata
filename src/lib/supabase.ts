import { createClient, type Session, type User } from '@supabase/supabase-js';
import {
  consumeFirebaseRedirectResult,
  isFirebaseConfigured,
  signInWithAppleFirebase,
  signInWithFacebookFirebase,
  signInWithGoogleFirebase,
  signOutFirebase,
  syncFirebaseUserRecords,
  type FirebaseSocialProvider,
} from '@/firebase';

export type { SiteConfig, GalleryItem, FeedbackEntry } from './constants';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
const envApiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
const API_BASE_STORAGE_KEY = 'bkm_api_base_url';

export function getApiBaseUrl(): string {
  if (envApiBaseUrl) return envApiBaseUrl;
  try {
    const saved = (localStorage.getItem(API_BASE_STORAGE_KEY) || '').trim().replace(/\/+$/, '');
    if (saved && /^https?:\/\//i.test(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return '';
}

export const apiBaseUrl = envApiBaseUrl;
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export function isNativeAppWithoutBackend(): boolean {
  if (typeof window === 'undefined' || isSupabaseConfigured) return false;
  const hasCapacitor = Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.());
  return hasCapacitor && !getApiBaseUrl();
}

const TOKEN_STORAGE_KEY = 'bkm_auth_token';
const KIND_STORAGE_KEY = 'bkm_auth_kind';

export type AuthKind = 'user' | 'admin';

export interface UserProvidersAvailability {
  google: { enabled: boolean; mode: 'firebase' };
  facebook: { enabled: boolean; mode: 'server' | 'firebase' };
  apple: { enabled: boolean; mode: 'server' | 'firebase' };
}

function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`;
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null, kind?: AuthKind | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      if (kind) localStorage.setItem(KIND_STORAGE_KEY, kind);
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(KIND_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getStoredAuthKind(): AuthKind | null {
  try {
    const val = localStorage.getItem(KIND_STORAGE_KEY);
    return val === 'admin' || val === 'user' ? val : null;
  } catch {
    return null;
  }
}

type AuthListener = (event: string, session: Session | null) => void;
const authListeners = new Set<AuthListener>();

function emitAuth(event: string, session: Session | null) {
  for (const listener of authListeners) {
    try {
      listener(event, session);
    } catch {
      // ignore listener errors
    }
  }
}

type RealtimeHandler = {
  event: string;
  table: string;
  callback: (payload: { eventType: string; new: unknown; old: unknown }) => void;
};

let eventSource: EventSource | null = null;
const channelRegistry = new Map<string, RealtimeHandler[]>();

function ensureEventSource() {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined' || eventSource) return;
  try {
    eventSource = new EventSource(apiUrl('/api/realtime'));
    eventSource.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          table?: string;
          event?: string;
          new?: unknown;
          old?: unknown;
        };
        if (!msg.table) return;
        for (const handlers of channelRegistry.values()) {
          for (const h of handlers) {
            if (h.table === msg.table && (h.event === '*' || h.event === msg.event)) {
              h.callback({
                eventType: msg.event || 'UPDATE',
                new: msg.new ?? null,
                old: msg.old ?? null,
              });
            }
          }
        }
      } catch {
        // ignore malformed SSE event
      }
    };
  } catch {
    // ignore EventSource initialization errors
  }
}

class LocalQueryBuilder {
  private table: string;
  private op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select';
  private filters: { type: string; col: string; val: unknown }[] = [];
  private orderBy?: { col: string; ascending: boolean };
  private limitNum?: number;
  private wantSingle = false;
  private payloadData: unknown;
  private conflictCol?: string;

  constructor(table: string) {
    this.table = table;
  }

  select(_cols = '*') {
    if (this.op === 'select') this.op = 'select';
    return this;
  }

  insert(rows: unknown) {
    this.op = 'insert';
    this.payloadData = rows;
    return this;
  }

  upsert(rows: unknown, opts?: { onConflict?: string }) {
    this.op = 'upsert';
    this.payloadData = rows;
    this.conflictCol = opts?.onConflict;
    return this;
  }

  update(patch: unknown) {
    this.op = 'update';
    this.payloadData = patch;
    return this;
  }

  delete() {
    this.op = 'delete';
    return this;
  }

  eq(col: string, val: unknown) {
    this.filters.push({ type: 'eq', col, val });
    return this;
  }

  neq(col: string, val: unknown) {
    this.filters.push({ type: 'neq', col, val });
    return this;
  }

  gt(col: string, val: unknown) {
    this.filters.push({ type: 'gt', col, val });
    return this;
  }

  gte(col: string, val: unknown) {
    this.filters.push({ type: 'gte', col, val });
    return this;
  }

  lt(col: string, val: unknown) {
    this.filters.push({ type: 'lt', col, val });
    return this;
  }

  lte(col: string, val: unknown) {
    this.filters.push({ type: 'lte', col, val });
    return this;
  }

  in(col: string, val: unknown[]) {
    this.filters.push({ type: 'in', col, val });
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending ?? true };
    return this;
  }

  limit(n: number) {
    this.limitNum = n;
    return this;
  }

  maybeSingle() {
    this.wantSingle = true;
    return this;
  }

  single() {
    this.wantSingle = true;
    return this;
  }

  private async exec(): Promise<{ data: unknown; error: { message: string } | null }> {
    try {
      const token = getStoredToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;

      const resp = await fetch(apiUrl(`/api/db/${encodeURIComponent(this.table)}`), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          op: this.op,
          filters: this.filters,
          orderBy: this.orderBy,
          limit: this.limitNum,
          maybeSingle: this.wantSingle,
          payload: this.payloadData,
          onConflict: this.conflictCol,
        }),
      });
      const json = (await resp.json().catch(() => null)) as {
        data?: unknown;
        error?: string | { message: string } | null;
      } | null;
      if (!resp.ok || json?.error) {
        const msg =
          typeof json?.error === 'string'
            ? json.error
            : json?.error?.message || `Database error (${resp.status})`;
        return { data: null, error: { message: msg } };
      }
      return { data: json?.data ?? null, error: null };
    } catch (err) {
      return {
        data: null,
        error: { message: err instanceof Error ? err.message : 'Network error' },
      };
    }
  }

  then<TResult1 = { data: unknown; error: { message: string } | null }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: any; error: { message: string } | null }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.exec().then(onfulfilled, onrejected);
  }
}

async function fetchLocalSessionInfo(): Promise<{
  session: Session | null;
  authKind: AuthKind | null;
  profile: Record<string, unknown> | null;
}> {
  try {
    const token = getStoredToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await fetch(apiUrl('/api/auth/session'), {
      credentials: 'include',
      headers,
    });
    if (!resp.ok) return { session: null, authKind: null, profile: null };
    const data = (await resp.json()) as {
      user?: User | null;
      profile?: Record<string, unknown> | null;
      authKind?: AuthKind | null;
    };
    if (!data.user) {
      setStoredToken(null);
      return { session: null, authKind: null, profile: null };
    }
    const kind = data.authKind === 'admin' ? 'admin' : 'user';
    setStoredToken(token || 'cookie-session', kind);
    return {
      session: {
        access_token: token || 'cookie-session',
        refresh_token: '',
        expires_in: 604800,
        token_type: 'bearer',
        user: data.user,
      } as Session,
      authKind: kind,
      profile: data.profile ?? null,
    };
  } catch {
    return { session: null, authKind: null, profile: null };
  }
}

async function fetchLocalSession(): Promise<Session | null> {
  const info = await fetchLocalSessionInfo();
  return info.session;
}

export async function fetchUserAuthProviders(): Promise<UserProvidersAvailability> {
  try {
    const resp = await fetch(apiUrl('/api/auth/user/providers'), { credentials: 'include' });
    if (resp.ok) {
      return (await resp.json()) as UserProvidersAvailability;
    }
  } catch {
    // fall back to Firebase capabilities
  }
  return {
    google: { enabled: isFirebaseConfigured, mode: 'firebase' },
    facebook: { enabled: isFirebaseConfigured, mode: 'firebase' },
    apple: { enabled: isFirebaseConfigured, mode: 'firebase' },
  };
}

async function exchangeFirebaseSocialLogin(params: {
  idToken: string;
  provider: FirebaseSocialProvider;
  fullName?: string;
}): Promise<{ ok: boolean; session: Session | null; error?: string }> {
  const resp = await fetch(apiUrl('/api/auth/firebase-login'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    error?: string;
    session?: Session;
  };
  if (!resp.ok || !json.session) {
    await signOutFirebase();
    return { ok: false, session: null, error: json.error || 'Sign-in failed.' };
  }
  setStoredToken(json.session.access_token, 'user');
  emitAuth('SIGNED_IN', json.session);
  return { ok: true, session: json.session };
}

async function runServerOAuthPopup(provider: 'facebook' | 'apple'): Promise<{
  ok: boolean;
  error?: string;
}> {
  const popup = window.open(
    'about:blank',
    `bkm_oauth_${provider}`,
    'width=520,height=660,menubar=no,toolbar=no,status=no'
  );
  const urlResp = await fetch(apiUrl(`/api/auth/oauth/${provider}/url`), {
    credentials: 'include',
  });
  const urlJson = (await urlResp.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!urlResp.ok || !urlJson.url) {
    if (popup && !popup.closed) popup.close();
    return { ok: false, error: urlJson.error || `${provider} login is unavailable right now.` };
  }

  if (!popup || popup.closed) {
    window.location.assign(urlJson.url);
    return { ok: false, error: `OAUTH_REDIRECT_INITIATED:${provider}` };
  }
  popup.location.href = urlJson.url;

  return new Promise((resolve) => {
    let settled = false;
    const finish = (res: { ok: boolean; error?: string }) => {
      if (settled) return;
      settled = true;
      window.removeEventListener('message', onMessage);
      window.clearInterval(pollTimer);
      resolve(res);
    };

    const completeSessionCheck = async (errMsg?: string) => {
      const info = await fetchLocalSessionInfo();
      if (info.session) {
        emitAuth('SIGNED_IN', info.session);
        finish({ ok: true });
      } else {
        finish({ ok: false, error: errMsg || `${provider} sign-in did not complete.` });
      }
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const payload = event.data as {
        type?: string;
        provider?: string;
        ok?: boolean;
        error?: string;
      } | null;
      if (!payload || payload.type !== 'BKM_OAUTH_COMPLETE' || payload.provider !== provider) return;
      if (payload.ok) {
        void completeSessionCheck();
      } else {
        finish({ ok: false, error: payload.error || `${provider} sign-in failed.` });
      }
    };

    window.addEventListener('message', onMessage);
    const pollTimer = window.setInterval(() => {
      if (popup.closed) {
        void completeSessionCheck('Sign-in window was closed before completing login.');
      }
    }, 350);
  });
}

const localClient = {
  from(table: string) {
    return new LocalQueryBuilder(table);
  },
  channel(name: string) {
    const handlers: RealtimeHandler[] = [];
    const ch = {
      on(
        _type: string,
        filter: { event?: string; table: string },
        callback: (payload: { eventType: string; new: unknown; old: unknown }) => void
      ) {
        handlers.push({ event: filter.event || '*', table: filter.table, callback });
        return ch;
      },
      subscribe() {
        channelRegistry.set(name, handlers);
        ensureEventSource();
        return ch;
      },
    };
    return ch;
  },
  async removeChannel(ch: unknown) {
    for (const [k, v] of channelRegistry.entries()) {
      if ((ch as { _name?: string })?._name === k || v.length >= 0) {
        channelRegistry.delete(k);
        break;
      }
    }
  },
  auth: {
    async getSession() {
      const session = await fetchLocalSession();
      return { data: { session }, error: null };
    },
    async getUser() {
      const session = await fetchLocalSession();
      return { data: { user: session?.user ?? null }, error: null };
    },
    onAuthStateChange(cb: AuthListener) {
      authListeners.add(cb);
      return {
        data: {
          subscription: {
            unsubscribe: () => {
              authListeners.delete(cb);
            },
          },
        },
      };
    },
    async signInWithPassword({ email, password }: { email: string; password: string }) {
      const resp = await fetch(apiUrl('/api/auth/login'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        session?: Session;
        user?: User;
      };
      if (!resp.ok) {
        return { data: { user: null, session: null }, error: { message: json.error || 'Sign in failed' } };
      }
      if (json.session?.access_token) setStoredToken(json.session.access_token, 'user');
      emitAuth('SIGNED_IN', json.session ?? null);
      return { data: { user: json.user ?? null, session: json.session ?? null }, error: null };
    },
    async signUp({ email, password, fullName }: { email: string; password: string; fullName?: string }) {
      const resp = await fetch(apiUrl('/api/auth/signup'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, fullName }),
      });
      const json = (await resp.json().catch(() => ({}))) as {
        error?: string;
        session?: Session;
        user?: User;
      };
      if (!resp.ok) {
        return { data: { user: null, session: null }, error: { message: json.error || 'Sign up failed' } };
      }
      if (json.session?.access_token) setStoredToken(json.session.access_token, 'user');
      emitAuth('SIGNED_IN', json.session ?? null);
      return { data: { user: json.user ?? null, session: json.session ?? null }, error: null };
    },
    async signInWithOAuth(opts: { provider: string; options?: unknown }) {
      const provider = opts.provider as FirebaseSocialProvider;
      if (!['google', 'facebook', 'apple'].includes(provider)) {
        return {
          data: { provider: opts.provider, url: null },
          error: { message: 'Unsupported sign-in provider.' },
        };
      }
      try {
        const providers = await fetchUserAuthProviders();
        if (
          (provider === 'facebook' && providers.facebook.mode === 'server') ||
          (provider === 'apple' && providers.apple.mode === 'server')
        ) {
          const popupRes = await runServerOAuthPopup(provider);
          if (!popupRes.ok) {
            return {
              data: { provider, url: null },
              error: { message: popupRes.error || `${provider} sign-in failed.` },
            };
          }
          return { data: { provider, url: null }, error: null };
        }

        if (!isFirebaseConfigured) {
          return {
            data: { provider, url: null },
            error: { message: 'Authentication is not configured yet.' },
          };
        }

        const authResult =
          provider === 'facebook'
            ? await signInWithFacebookFirebase()
            : provider === 'apple'
              ? await signInWithAppleFirebase()
              : await signInWithGoogleFirebase();

        const exchanged = await exchangeFirebaseSocialLogin({
          idToken: authResult.idToken,
          provider,
          fullName: authResult.user.displayName || undefined,
        });
        if (!exchanged.ok) {
          return {
            data: { provider, url: null },
            error: { message: exchanged.error || 'Sign-in failed.' },
          };
        }
        void syncFirebaseUserRecords(authResult.user);
        return { data: { provider, url: null }, error: null };
      } catch (err) {
        const msg = err instanceof Error ? err.message : `${provider} sign-in failed`;
        return {
          data: { provider, url: null },
          error: { message: msg },
        };
      }
    },
    async signOut() {
      await signOutFirebase();
      await fetch(apiUrl('/api/auth/logout'), { method: 'POST', credentials: 'include' }).catch(() => {});
      setStoredToken(null);
      emitAuth('SIGNED_OUT', null);
      return { error: null };
    },
    async updateUser({ password, currentPassword }: { password: string; currentPassword?: string }) {
      const token = getStoredToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch(apiUrl('/api/auth/update-user'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ password, currentPassword }),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string; user?: User };
      if (!resp.ok) {
        return { data: { user: null }, error: { message: json.error || 'Update failed' } };
      }
      return { data: { user: json.user ?? null }, error: null };
    },
    async resetPasswordForEmail(email: string, _opts?: unknown) {
      const resp = await fetch(apiUrl('/api/auth/reset-password'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const json = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        return { data: {}, error: { message: json.error || 'Reset failed' } };
      }
      return { data: {}, error: null };
    },
  },
};

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : (localClient as unknown as ReturnType<typeof createClient>);

export async function invokeEdgeFunction<T = Record<string, unknown>>(
  fnName: 'admin-auth' | 'chat-ai' | 'create-admin' | 'social-sync',
  body: Record<string, unknown>,
  accessToken?: string,
  opts?: { signal?: AbortSignal }
): Promise<{ ok: boolean; status: number; data: T | null }> {
  const token = accessToken ?? getStoredToken() ?? undefined;
  const url = isSupabaseConfigured
    ? `${supabaseUrl}/functions/v1/${fnName}`
    : apiUrl(`/api/functions/${fnName}`);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (isSupabaseConfigured) headers.apikey = supabaseAnonKey;

  const resp = await fetch(url, {
    method: 'POST',
    credentials: isSupabaseConfigured ? 'omit' : 'include',
    headers,
    body: JSON.stringify(body),
    signal: opts?.signal,
  });
  const data = (await resp.json().catch(() => null)) as T | null;
  return { ok: resp.ok, status: resp.status, data };
}

export async function processPendingFirebaseRedirect(): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  const redirectRes = await consumeFirebaseRedirectResult();
  if (!redirectRes) return false;
  const exchanged = await exchangeFirebaseSocialLogin({
    idToken: redirectRes.idToken,
    provider: redirectRes.provider,
    fullName: redirectRes.user.displayName || undefined,
  });
  if (exchanged.ok) {
    void syncFirebaseUserRecords(redirectRes.user);
    return true;
  }
  return false;
}

export async function getSessionWithKind(): Promise<{
  session: Session | null;
  authKind: AuthKind | null;
}> {
  if (isSupabaseConfigured) {
    const { data } = await supabase.auth.getSession();
    return { session: data.session ?? null, authKind: data.session ? 'user' : null };
  }
  const info = await fetchLocalSessionInfo();
  return { session: info.session, authKind: info.authKind };
}

export async function checkNeedsOwnerSetup(): Promise<boolean> {
  if (isSupabaseConfigured) return false;
  try {
    const resp = await fetch(apiUrl('/api/auth/admin/setup-status'), { credentials: 'include' });
    const data = (await resp.json().catch(() => null)) as { setupRequired?: boolean } | null;
    return Boolean(data?.setupRequired);
  } catch {
    return false;
  }
}

export async function bootstrapOwnerAccount(params: {
  email: string;
  password: string;
  fullName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(apiUrl('/api/auth/admin/bootstrap-owner'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    error?: string;
    session?: Session;
  };
  if (!resp.ok) {
    return { ok: false, error: json.error || 'Could not initialize Owner account.' };
  }
  if (json.session?.access_token) setStoredToken(json.session.access_token, 'admin');
  emitAuth('SIGNED_IN', json.session ?? null);
  return { ok: true };
}

export async function adminSignIn(params: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (isSupabaseConfigured) {
    const { error } = await supabase.auth.signInWithPassword(params);
    return error ? { ok: false, error: error.message } : { ok: true };
  }
  const resp = await fetch(apiUrl('/api/auth/admin/login'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    error?: string;
    session?: Session;
  };
  if (!resp.ok || !json.session) {
    return { ok: false, error: json.error || 'Invalid email or password.' };
  }
  setStoredToken(json.session.access_token, 'admin');
  emitAuth('SIGNED_IN', json.session);
  return { ok: true };
}

export async function adminForgotPassword(email: string): Promise<{ ok: boolean; message: string }> {
  const resp = await fetch(apiUrl('/api/auth/admin/forgot-password'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const json = (await resp.json().catch(() => ({}))) as { message?: string; error?: string };
  if (!resp.ok) {
    return { ok: false, message: json.error || 'Could not process reset request.' };
  }
  return {
    ok: true,
    message:
      json.message ||
      'If that administrator email is registered, password reset instructions have been issued.',
  };
}

export async function adminResetPassword(params: {
  token: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(apiUrl('/api/auth/admin/reset-password'), {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const json = (await resp.json().catch(() => ({}))) as {
    error?: string;
    session?: Session;
  };
  if (!resp.ok) {
    return { ok: false, error: json.error || 'Could not reset password.' };
  }
  if (json.session?.access_token) {
    setStoredToken(json.session.access_token, 'admin');
    emitAuth('SIGNED_IN', json.session);
  }
  return { ok: true };
}

export async function adminChangePassword(params: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ ok: boolean; error?: string }> {
  const token = getStoredToken();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const resp = await fetch(apiUrl('/api/auth/admin/change-password'), {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(params),
  });
  const json = (await resp.json().catch(() => ({}))) as { error?: string };
  if (!resp.ok) {
    return { ok: false, error: json.error || 'Could not update admin password.' };
  }
  return { ok: true };
}
