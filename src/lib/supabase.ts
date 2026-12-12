import { createClient, type Session, type User } from '@supabase/supabase-js';
import {
  isFirebaseConfigured,
  signInWithGoogleFirebase,
  signOutFirebase,
  syncFirebaseUserRecords,
} from '@/firebase';

export type { SiteConfig, GalleryItem, FeedbackEntry } from './constants';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();
export const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

const TOKEN_STORAGE_KEY = 'bkm_auth_token';

function apiUrl(path: string): string {
  return `${apiBaseUrl}${path}`;
}

function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage errors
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

async function fetchLocalSession(): Promise<Session | null> {
  try {
    const token = getStoredToken();
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const resp = await fetch(apiUrl('/api/auth/session'), {
      credentials: 'include',
      headers,
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { user?: User | null };
    if (!data.user) {
      setStoredToken(null);
      return null;
    }
    return {
      access_token: token || 'cookie-session',
      refresh_token: '',
      expires_in: 604800,
      token_type: 'bearer',
      user: data.user,
    } as Session;
  } catch {
    return null;
  }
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
      if (json.session?.access_token) setStoredToken(json.session.access_token);
      emitAuth('SIGNED_IN', json.session ?? null);
      return { data: { user: json.user ?? null, session: json.session ?? null }, error: null };
    },
    async signUp({ email, password }: { email: string; password: string }) {
      const resp = await fetch(apiUrl('/api/auth/signup'), {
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
        return { data: { user: null, session: null }, error: { message: json.error || 'Sign up failed' } };
      }
      if (json.session?.access_token) setStoredToken(json.session.access_token);
      emitAuth('SIGNED_IN', json.session ?? null);
      return { data: { user: json.user ?? null, session: json.session ?? null }, error: null };
    },
    async signInWithOAuth(opts: { provider: string; options?: unknown }) {
      if (opts.provider !== 'google') {
        return {
          data: { provider: opts.provider, url: null },
          error: { message: 'Only Google sign-in is enabled via Firebase Authentication.' },
        };
      }
      if (!isFirebaseConfigured) {
        return {
          data: { provider: opts.provider, url: null },
          error: { message: 'Firebase Authentication is not configured yet.' },
        };
      }
      try {
        const { user: fbUser, idToken } = await signInWithGoogleFirebase();
        const resp = await fetch(apiUrl('/api/auth/firebase-login'), {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        const json = (await resp.json().catch(() => ({}))) as {
          error?: string;
          session?: Session;
          user?: User;
          profile?: { role?: 'user' | 'temple_staff' | 'admin' | 'owner' };
        };
        if (!resp.ok || !json.session) {
          await signOutFirebase();
          return {
            data: { provider: opts.provider, url: null },
            error: { message: json.error || 'Google sign-in failed.' },
          };
        }
        setStoredToken(json.session.access_token);
        void syncFirebaseUserRecords(fbUser, json.profile?.role || 'user');
        emitAuth('SIGNED_IN', json.session);
        return { data: { provider: 'google', url: null }, error: null };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google sign-in failed';
        return {
          data: { provider: opts.provider, url: null },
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
    async updateUser({ password }: { password: string }) {
      const token = getStoredToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const resp = await fetch(apiUrl('/api/auth/update-user'), {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ password }),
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
  accessToken?: string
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
  });
  const data = (await resp.json().catch(() => null)) as T | null;
  return { ok: resp.ok, status: resp.status, data };
}

export async function checkNeedsOwnerSetup(): Promise<boolean> {
  if (isSupabaseConfigured) return false;
  try {
    const resp = await fetch(apiUrl('/api/auth/session'), { credentials: 'include' });
    const data = (await resp.json().catch(() => null)) as { needsOwnerSetup?: boolean } | null;
    return Boolean(data?.needsOwnerSetup);
  } catch {
    return false;
  }
}

export async function bootstrapOwnerAccount(params: {
  email: string;
  password: string;
  fullName?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const resp = await fetch(apiUrl('/api/auth/bootstrap-owner'), {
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
  if (json.session?.access_token) setStoredToken(json.session.access_token);
  emitAuth('SIGNED_IN', json.session ?? null);
  return { ok: true };
}
