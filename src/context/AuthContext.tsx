import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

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
}

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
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
      const data = await response.json() as { city?: string; country_name?: string; ip?: string };
      location = [data.city, data.country_name].filter(Boolean).join(', ') || location;
      ip = data.ip || ip;
    }
  } catch { /* metadata is best effort */ }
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
  const [loading, setLoading] = useState(true);

  const loadProfile = async (currentUser: User | null) => {
    if (!currentUser) { setProfile(null); return; }
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle();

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
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      await loadProfile(session?.user ?? null);
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session: Session | null) => {
      void (async () => {
        setUser(session?.user ?? null);
        await loadProfile(session?.user ?? null);
        if (event === 'SIGNED_IN' && session?.user) await recordLogin(session.user);
      })();
    });

    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      profile,
      loading,
      signOut: () => supabase.auth.signOut().then(() => undefined),
      refreshProfile: () => loadProfile(user),
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
