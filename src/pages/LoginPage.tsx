import { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, LoaderCircle, Lock, LogIn } from 'lucide-react';
import {
  adminForgotPassword,
  adminResetPassword,
  adminSignIn,
  bootstrapOwnerAccount,
  checkNeedsOwnerSetup,
  invokeEdgeFunction,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useSiteData } from '@/hooks/useSiteData';

export default function LoginPage() {
  const { user, authKind, loading } = useAuth();
  const { logo } = useSiteData();
  const initialToken =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('resetToken') || ''
      : '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(initialToken);
  const [view, setView] = useState<'login' | 'forgot' | 'reset'>(
    initialToken ? 'reset' : 'login'
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);

  useEffect(() => {
    void checkNeedsOwnerSetup().then(setNeedsOwnerSetup);
  }, []);

  // Only verified private admin sessions redirect to /admin.
  // Regular user OAuth sessions remain completely separated and are never evaluated as admins here.
  useEffect(() => {
    if (loading || !user || authKind !== 'admin') return;
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const resp = await invokeEdgeFunction<{ authorized?: boolean }>(
        'admin-auth',
        { action: 'whoami' },
        session.access_token
      );
      if (resp.ok && resp.data?.authorized) {
        window.location.replace('/admin');
      }
    })();
  }, [loading, user, authKind]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Enter both email and password.');
      setBusy(false);
      return;
    }

    if (needsOwnerSetup && !isSupabaseConfigured) {
      const setupRes = await bootstrapOwnerAccount({ email: cleanEmail, password });
      if (!setupRes.ok) {
        setError(setupRes.error || 'Could not initialize administrator access.');
        setBusy(false);
        return;
      }
      setInfo('Administrator access initialized. Opening dashboard…');
      window.location.replace('/admin');
      return;
    }

    const res = await adminSignIn({ email: cleanEmail, password });
    if (!res.ok) {
      setError(res.error || 'Invalid email or password.');
      setBusy(false);
      return;
    }

    setInfo('Verified! Opening Admin Panel…');
    window.location.replace('/admin');
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Enter your administrator email address.');
      setBusy(false);
      return;
    }
    const res = await adminForgotPassword(email.trim());
    if (!res.ok) {
      setError(res.message);
    } else {
      setInfo(res.message);
    }
    setBusy(false);
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    if (!resetToken.trim()) {
      setError('Reset token is required.');
      setBusy(false);
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      setBusy(false);
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      setBusy(false);
      return;
    }

    const res = await adminResetPassword({ token: resetToken.trim(), newPassword: password });
    if (!res.ok) {
      setError(res.error || 'Could not reset password.');
      setBusy(false);
      return;
    }
    setInfo('Password updated! Opening Admin Panel…');
    window.location.replace('/admin');
  };

  return (
    <main className="min-h-screen bg-[#fff8ed] flex items-center justify-center px-4 pt-10 pb-24 text-stone-900">
      <div className="w-full max-w-md">
        <a href="/" className="text-orange-700 font-semibold">
          ← Back to the temple website
        </a>

        <div className="mt-5 rounded-3xl bg-white p-7 shadow-xl shadow-orange-900/10 border border-orange-100">
          <div className="flex items-center gap-3">
            <img
              src={logo}
              alt="Shri Shri Buri Kali Mata logo"
              data-testid="unified-temple-logo"
              className="h-11 w-11 rounded-full border border-orange-200 object-cover shadow-sm"
            />
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.2em] text-orange-600">
                <Lock size={14} /> Private Administration
              </div>
              <h1 className="mt-0.5 text-2xl font-bold">
            {view === 'forgot'
              ? 'Reset administrator password'
              : view === 'reset'
                ? 'Set new administrator password'
                : 'Admin sign in'}
              </h1>
            </div>
          </div>
          <p className="mt-2 text-sm text-stone-600">
            {view === 'forgot'
              ? 'Enter your authorized administrator email to receive password reset instructions.'
              : view === 'reset'
                ? 'Enter your reset token and choose a new password of at least 8 characters.'
                : 'Authorized temple administrators sign in exclusively with email and password.'}
          </p>

          {needsOwnerSetup && view === 'login' && !isSupabaseConfigured && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              <b>Initial Setup:</b> Enter an authorized administrator email and choose a strong password (minimum 8 characters) to activate management access.
            </div>
          )}

          {!loading && user && authKind !== 'admin' && view === 'login' && (
            <div className="mt-3 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-xs leading-relaxed text-orange-900">
              Signed in as Devotee (<b>{user.email}</b>). Sign in below with your Administrator email and password to switch to the Admin Panel.
            </div>
          )}

          {view === 'forgot' && (
            <form onSubmit={(e) => void handleForgot(e)} className="mt-6 grid gap-3" data-testid="admin-forgot-form">
              <label className="text-sm font-semibold">
                Administrator Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                  placeholder="admin@example.com"
                />
              </label>

              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}

              <button
                disabled={busy}
                className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy ? <LoaderCircle size={17} className="animate-spin" /> : <KeyRound size={17} />}
                Request password reset
              </button>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setView('reset');
                    setError('');
                    setInfo('');
                  }}
                  className="text-xs font-semibold text-stone-500 underline"
                >
                  Have a reset token?
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setView('login');
                    setError('');
                    setInfo('');
                  }}
                  className="text-sm font-semibold text-orange-700"
                >
                  Back to sign in
                </button>
              </div>
            </form>
          )}

          {view === 'reset' && (
            <form onSubmit={(e) => void handleReset(e)} className="mt-6 grid gap-3" data-testid="admin-reset-form">
              <label className="text-sm font-semibold">
                Reset Token
                <input
                  required
                  type="text"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-mono text-xs outline-none focus:border-orange-500"
                  placeholder="Paste your password reset token"
                />
              </label>

              <label className="text-sm font-semibold">
                New Password
                <div className="relative">
                  <input
                    required
                    minLength={8}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-stone-400"
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>

              <label className="text-sm font-semibold">
                Confirm New Password
                <div className="relative">
                  <input
                    required
                    minLength={8}
                    type={showConfirm ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                    placeholder="Re-enter your password"
                  />
                  <button
                    type="button"
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    onClick={() => setShowConfirm(!showConfirm)}
                    className="absolute right-3 top-3.5 text-stone-400"
                  >
                    {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>

              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}

              <button
                disabled={busy}
                className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy ? <LoaderCircle size={17} className="animate-spin" /> : <KeyRound size={17} />}
                Update password &amp; sign in
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setView('login');
                  setError('');
                  setInfo('');
                }}
                className="text-sm font-semibold text-orange-700"
              >
                Back to sign in
              </button>
            </form>
          )}

          {view === 'login' && (
            <form onSubmit={(e) => void handleLogin(e)} className="mt-6 grid gap-3" data-testid="admin-login-form">
              <label className="text-sm font-semibold">
                Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                  placeholder="admin@example.com"
                />
              </label>

              <label className="text-sm font-semibold">
                Password
                <div className="relative">
                  <input
                    required
                    minLength={needsOwnerSetup ? 8 : 6}
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                    placeholder={needsOwnerSetup ? 'Choose at least 8 characters' : 'Enter your password'}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3.5 text-stone-400"
                  >
                    {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </div>
              </label>

              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}

              <button
                disabled={busy}
                className="mt-1 h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {busy ? <LoaderCircle size={17} className="animate-spin" /> : <LogIn size={17} />}
                <span>{needsOwnerSetup ? 'Initialize & Sign In' : 'Sign in'}</span>
              </button>

              <div className="flex items-center justify-between pt-1">
                <a href="/user-login" className="text-xs font-semibold text-stone-500 hover:text-orange-700">
                  Devotee Sign In →
                </a>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setView('forgot');
                    setError('');
                    setInfo('');
                  }}
                  className="text-sm font-semibold text-stone-500 underline"
                >
                  Forgot password?
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

