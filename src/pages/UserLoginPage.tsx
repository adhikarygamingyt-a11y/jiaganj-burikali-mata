import { useEffect, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, LoaderCircle, LogIn, Mail, UserPlus } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useSiteData } from '@/hooks/useSiteData';

function friendlyUserAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('oauth_redirect_initiated')) {
    return 'Redirecting you securely to complete sign-in…';
  }
  if (lower.includes('invalid') && lower.includes('password')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (lower.includes('already exists') || lower.includes('already registered')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return 'The sign-in window was closed before completing authentication.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'This domain is not authorized for OAuth popups yet. Please contact the website maintainer.';
  }
  if (lower.includes('network') || lower.includes('fetch')) {
    return 'Network connection error. Please check your internet connection and try again.';
  }
  return message;
}

export default function UserLoginPage() {
  const { user, authKind, loading } = useAuth();
  const { logo } = useSiteData();
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busyProvider, setBusyProvider] = useState<'google' | 'facebook' | 'apple' | 'email' | null>(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!loading && user) {
      window.location.replace(authKind === 'admin' ? '/admin' : '/account');
    }
  }, [loading, user, authKind]);

  const handleOAuth = async (provider: 'google' | 'facebook' | 'apple') => {
    setBusyProvider(provider);
    setError('');
    setInfo('');
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/account` },
    });
    if (authError) {
      const msg = friendlyUserAuthError(authError.message);
      if (authError.message.startsWith('OAUTH_REDIRECT_INITIATED:')) {
        setInfo(msg);
      } else {
        setError(msg);
      }
      setBusyProvider(null);
      return;
    }
    setInfo('Signed in successfully! Opening your devotee account…');
    window.location.replace('/account');
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusyProvider('email');
    const client = supabase.auth as unknown as {
      signInWithPassword: (p: { email: string; password: string }) => Promise<{ error: { message: string } | null }>;
      signUp: (p: { email: string; password: string; fullName?: string }) => Promise<{ error: { message: string } | null }>;
    };
    const res =
      mode === 'signup'
        ? await client.signUp({ email: cleanEmail, password, fullName: fullName.trim() || undefined })
        : await client.signInWithPassword({ email: cleanEmail, password });

    if (res.error) {
      setError(friendlyUserAuthError(res.error.message));
      setBusyProvider(null);
      return;
    }
    setInfo(mode === 'signup' ? 'Account created! Redirecting…' : 'Welcome back! Redirecting…');
    window.location.replace('/account');
  };

  return (
    <main className="min-h-screen bg-[#0c0608] text-[#fef3e0] flex items-center justify-center px-4 pt-10 pb-24">
      <div className="w-full max-w-md">
        <a
          href="/"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#e6b250] hover:text-[#f8d383] transition"
        >
          <ArrowLeft size={16} /> Back to temple website
        </a>

        <div className="mt-5 rounded-3xl border border-[#e6b250]/25 bg-[#180b0f] p-7 shadow-2xl shadow-black/60">
          <div className="text-center">
            <img
              src={logo}
              alt="Shri Shri Buri Kali Mata logo"
              data-testid="unified-temple-logo"
              className="mx-auto mb-3 h-14 w-14 rounded-full border-2 border-[#e6b250]/60 object-cover shadow-md"
            />
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e6b250]">
              ভক্ত অ্যাকাউন্ট · Devotee Sign In
            </p>
            <h1 className="mt-2 text-2xl font-bold text-[#fff6e7]">
              Shri Shri Buri Kali Mata
            </h1>
            <p className="mt-2 text-sm text-[#d9c1a3]">
              Sign in or create your devotee account across web and mobile using Google, Facebook, Apple, or email.
            </p>
          </div>

          <div className="mt-6 grid gap-3" data-testid="user-oauth-providers">
            <button
              type="button"
              data-testid="oauth-google-btn"
              disabled={busyProvider !== null}
              onClick={() => void handleOAuth('google')}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-white px-4 text-sm font-semibold text-stone-900 shadow hover:bg-stone-100 disabled:opacity-60 transition"
            >
              {busyProvider === 'google' ? (
                <LoaderCircle size={18} className="animate-spin text-stone-700" />
              ) : (
                <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              <span>Continue with Google</span>
            </button>

            <button
              type="button"
              data-testid="oauth-facebook-btn"
              disabled={busyProvider !== null}
              onClick={() => void handleOAuth('facebook')}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-xl bg-[#1877F2] px-4 text-sm font-semibold text-white shadow hover:bg-[#166fe5] disabled:opacity-60 transition"
            >
              {busyProvider === 'facebook' ? (
                <LoaderCircle size={18} className="animate-spin text-white" />
              ) : (
                <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 12a10 10 0 1 0-11.56 9.88v-6.99H7.9V12h2.54V9.8c0-2.5 1.49-3.89 3.78-3.89 1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.78l-.44 2.89h-2.34v6.99A10 10 0 0 0 22 12Z" />
                </svg>
              )}
              <span>Continue with Facebook</span>
            </button>

            <button
              type="button"
              data-testid="oauth-apple-btn"
              disabled={busyProvider !== null}
              onClick={() => void handleOAuth('apple')}
              className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/20 bg-black px-4 text-sm font-semibold text-white shadow hover:bg-neutral-900 disabled:opacity-60 transition"
            >
              {busyProvider === 'apple' ? (
                <LoaderCircle size={18} className="animate-spin text-white" />
              ) : (
                <svg className="h-5 w-5 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M16.37 12.88c0-2.16 1.77-3.2 1.85-3.25-1.01-1.48-2.58-1.68-3.14-1.7-1.33-.14-2.61.79-3.29.79-.69 0-1.74-.77-2.86-.75-1.46.02-2.82.86-3.57 2.17-1.53 2.65-.39 6.57 1.09 8.71.73 1.05 1.59 2.23 2.72 2.19 1.1-.04 1.52-.71 2.85-.71 1.32 0 1.71.71 2.86.69 1.19-.02 1.94-1.06 2.66-2.12.85-1.24 1.19-2.44 1.21-2.5-.03-.01-2.38-.91-2.38-3.52ZM14.22 6.54c.6-.73 1-1.74.89-2.75-.86.03-1.91.57-2.53 1.3-.55.64-1.03 1.67-.9 2.66.96.07 1.94-.49 2.54-1.21Z" />
                </svg>
              )}
              <span>Continue with Apple</span>
            </button>
          </div>

          <p className="mt-3 text-center text-[11px] text-[#baa286]">
            Apple Private Email Relay (<span className="font-mono">@privaterelay.appleid.com</span>) is fully supported.
          </p>

          <div className="my-5 flex items-center gap-3 text-xs text-[#a58c70]">
            <span className="h-px flex-1 bg-[#e6b250]/20" />
            <span className="inline-flex items-center gap-1"><Mail size={12} /> OR WITH EMAIL</span>
            <span className="h-px flex-1 bg-[#e6b250]/20" />
          </div>

          <form onSubmit={(e) => void handleEmailAuth(e)} className="grid gap-3" data-testid="user-email-form">
            {mode === 'signup' && (
              <label className="text-xs font-semibold uppercase tracking-wider text-[#d9c1a3]">
                Full name (optional)
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e6b250]/25 bg-[#11070a] px-4 py-3 text-sm font-normal text-white outline-none focus:border-[#e6b250]"
                  placeholder="Your name"
                />
              </label>
            )}

            <label className="text-xs font-semibold uppercase tracking-wider text-[#d9c1a3]">
              Email address
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#e6b250]/25 bg-[#11070a] px-4 py-3 text-sm font-normal text-white outline-none focus:border-[#e6b250]"
                placeholder="you@example.com"
              />
            </label>

            <label className="text-xs font-semibold uppercase tracking-wider text-[#d9c1a3]">
              Password
              <div className="relative">
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e6b250]/25 bg-[#11070a] px-4 py-3 pr-11 text-sm font-normal text-white outline-none focus:border-[#e6b250]"
                  placeholder="At least 6 characters"
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3.5 text-[#a58c70] hover:text-white"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </label>

            {mode === 'signup' && (
              <label className="text-xs font-semibold uppercase tracking-wider text-[#d9c1a3]">
                Confirm password
                <input
                  required
                  minLength={6}
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#e6b250]/25 bg-[#11070a] px-4 py-3 text-sm font-normal text-white outline-none focus:border-[#e6b250]"
                  placeholder="Re-enter your password"
                />
              </label>
            )}

            {error && (
              <p role="alert" className="rounded-xl border border-red-500/40 bg-red-950/60 px-3 py-2.5 text-sm text-red-200">
                {error}
              </p>
            )}
            {info && (
              <p role="status" className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-3 py-2.5 text-sm text-emerald-200">
                {info}
              </p>
            )}

            <button
              type="submit"
              disabled={busyProvider !== null}
              className="mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#d4601a] to-[#e6b250] text-sm font-bold text-[#14070a] shadow hover:brightness-105 disabled:opacity-60 transition"
            >
              {busyProvider === 'email' ? (
                <LoaderCircle size={18} className="animate-spin" />
              ) : mode === 'signup' ? (
                <UserPlus size={18} />
              ) : (
                <LogIn size={18} />
              )}
              <span>{mode === 'signup' ? 'Create Devotee Account' : 'Sign In'}</span>
            </button>

            <button
              type="button"
              disabled={busyProvider !== null}
              onClick={() => {
                setMode(mode === 'signin' ? 'signup' : 'signin');
                setError('');
                setInfo('');
                setConfirmPassword('');
              }}
              className="mt-1 text-center text-sm font-semibold text-[#e6b250] hover:underline"
            >
              {mode === 'signin'
                ? 'New devotee? Create an account'
                : 'Already have an account? Sign in'}
            </button>
          </form>

          <div className="mt-5 border-t border-[#e6b250]/15 pt-4 text-center text-xs text-[#baa286]">
            Temple Administrator?{' '}
            <a
              href="/login"
              data-testid="goto-admin-login"
              className="font-semibold text-[#e6b250] underline-offset-4 hover:underline"
            >
              Sign in to Private Admin Portal →
            </a>
          </div>
        </div>
      </div>
    </main>
  );
}
