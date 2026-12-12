import { useEffect, useState } from 'react';
import { Facebook, Eye, EyeOff, LoaderCircle, LogIn, Shield, KeyRound, ShieldAlert } from 'lucide-react';
import { invokeEdgeFunction, isSupabaseConfigured, checkNeedsOwnerSetup, bootstrapOwnerAccount, supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';

export const ACCESS_DENIED_MESSAGE =
  'Access Denied. Your Google account is not authorized to access the Admin Panel. Please contact the website Owner.';

function friendlyError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) return 'Email or password is incorrect.';
  if (lower.includes('email not confirmed')) return 'Please confirm your email before signing in.';
  if (lower.includes('user already registered')) return 'An account with this email already exists. Try signing in instead.';
  if (lower.includes('password should be at least')) return 'Password must be at least 6 characters.';
  if (lower.includes('rate limit') || lower.includes('too many')) return 'Too many attempts. Please wait a moment and try again.';
  if (lower.includes('network') || lower.includes('fetch')) return 'Network error. Check your connection and try again.';
  if (lower.includes('popup-closed-by-user') || lower.includes('cancelled-popup-request')) {
    return 'Google sign-in popup was closed before completing login. Please try again.';
  }
  if (lower.includes('unauthorized-domain')) {
    return 'This preview domain is not authorized for Google popup login yet. Use Email & Password sign-in or authorize the domain in Firebase Auth.';
  }
  return message;
}

export default function LoginPage() {
  const { user, profile, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [signupMode, setSignupMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [denied, setDenied] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);

  const [needsOwnerSetup, setNeedsOwnerSetup] = useState(false);

  useEffect(() => {
    void checkNeedsOwnerSetup().then(setNeedsOwnerSetup);
  }, []);

  // After any sign-in, verify with the backend whether this account is
  // authorized for the Admin Panel. Unauthorized accounts are signed out
  // and shown the denial message — access is never decided in the browser.
  useEffect(() => {
    if (loading || !user) return;
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      const resp = await invokeEdgeFunction<{ authorized?: boolean }>(
        'admin-auth',
        { action: 'whoami' },
        session.access_token
      );
      if (resp.ok && resp.data?.authorized) {
        window.location.replace('/admin');
      } else {
        await supabase.auth.signOut();
        setDenied(true);
      }
    })();
  }, [loading, user]);

  const oauth = async (provider: 'google' | 'facebook') => {
    setBusy(true); setError(''); setInfo(''); setDenied(false);
    const { error: authError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/login` },
    });
    if (authError) {
      setError(friendlyError(authError.message));
      setBusy(false);
    } else {
      setInfo('Google account verified! Opening Admin Panel…');
      setBusy(false);
    }
  };

  const emailAuth = async (signup: boolean) => {
    setBusy(true); setError(''); setInfo(''); setDenied(false);
    if (needsOwnerSetup && !signup) {
      const res = await bootstrapOwnerAccount({ email, password });
      if (!res.ok) {
        setError(res.error || 'Could not initialize Owner account.');
        setBusy(false);
      } else {
        setInfo('Owner account initialized! Opening Admin Panel…');
      }
      return;
    }
    if (signup && password !== confirmPassword) {
      setError('Passwords do not match.');
      setBusy(false);
      return;
    }
    const result = signup
      ? await supabase.auth.signUp({ email, password })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) {
      setError(friendlyError(result.error.message));
      setBusy(false);
    } else if (signup) {
      if (result.data.session) {
        setInfo('Account created! Redirecting…');
      } else {
        setInfo('Account created. You can now sign in.');
        setSignupMode(false);
        setBusy(false);
      }
    }
  };

  const sendReset = async () => {
    setBusy(true); setError(''); setInfo('');
    if (!email.trim()) {
      setError('Enter your email address first.');
      setBusy(false);
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    if (resetError) {
      setError(friendlyError(resetError.message));
    } else {
      setInfo(`Password reset link sent to ${email.trim()}. Check your inbox (and spam folder).`);
    }
    setBusy(false);
  };

  return (
    <main className="min-h-screen bg-[#fff8ed] flex items-center justify-center px-4 py-10 text-stone-900">
      <div className="w-full max-w-md">
        <a href="/" className="text-orange-700 font-semibold">← Back to the temple website</a>
        <div className="mt-5 rounded-3xl bg-white p-7 shadow-xl shadow-orange-900/10 border border-orange-100">
          <div>
            <p className="text-xs uppercase tracking-[.2em] text-orange-600">Temple management</p>
            <h1 className="mt-2 text-2xl font-bold">Admin Panel sign in</h1>
          </div>
          <p className="mt-3 text-sm text-stone-600">
            Sign in with a Google account that the Owner has authorized. The public website does not require any login.
          </p>

          {denied && (
            <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 p-4">
              <ShieldAlert size={18} className="mt-0.5 shrink-0 text-red-600" />
              <p className="text-sm font-semibold text-red-700">{ACCESS_DENIED_MESSAGE}</p>
            </div>
          )}

          {needsOwnerSetup && !isSupabaseConfigured && (
            <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900">
              <b>First-time Owner Setup:</b> Enter the seeded Owner Gmail address (e.g. <code>adhikarygamingyt@gmail.com</code> or <code>adhikaryprivetlimited@gmail.com</code>) and choose your password below to activate the Admin Panel.
            </div>
          )}

          {forgotMode ? (
            <form onSubmit={(e) => { e.preventDefault(); void sendReset(); }} className="mt-6 grid gap-3">
              <label className="text-sm font-semibold">Email
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                  placeholder="you@example.com"
                />
              </label>
              {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
              {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}
              <button disabled={busy} className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                {busy ? <LoaderCircle size={17} className="animate-spin" /> : <KeyRound size={17} />}
                Send reset link
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => { setForgotMode(false); setError(''); setInfo(''); }}
                className="text-sm font-semibold text-orange-700"
              >
                Back to sign in
              </button>
            </form>
          ) : (
            <>
              <button disabled={busy} onClick={() => void oauth('google')} className="mt-6 h-12 w-full rounded-xl bg-stone-900 text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-60">
                <Shield size={18} /> Continue with Google
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
                <span className="h-px flex-1 bg-stone-200" /> OR EMAIL <span className="h-px flex-1 bg-stone-200" />
              </div>

              <form onSubmit={(e) => { e.preventDefault(); void emailAuth(signupMode); }} className="grid gap-3">
                <label className="text-sm font-semibold">Email
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
                    placeholder="you@example.com"
                  />
                </label>

                <label className="text-sm font-semibold">Password
                  <div className="relative">
                    <input
                      required
                      minLength={6}
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                      placeholder="At least 6 characters"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3 text-stone-400">
                      {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
                    </button>
                  </div>
                </label>

                {signupMode && (
                  <label className="text-sm font-semibold">Confirm password
                    <div className="relative">
                      <input
                        required
                        minLength={6}
                        type={showConfirm ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3 pr-12 font-normal outline-none focus:border-orange-500"
                        placeholder="Re-enter your password"
                      />
                      <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="absolute right-3 top-3 text-stone-400">
                        {showConfirm ? <EyeOff size={19} /> : <Eye size={19} />}
                      </button>
                    </div>
                  </label>
                )}

                {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                {info && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{info}</p>}

                <button disabled={busy} className="h-12 rounded-xl bg-orange-600 text-white font-bold flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy ? <LoaderCircle size={17} className="animate-spin" /> : <LogIn size={17} />}
                  {signupMode ? 'Create account' : 'Sign in'}
                </button>

                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setSignupMode(!signupMode);
                      setError('');
                      setInfo('');
                      setConfirmPassword('');
                    }}
                    className="text-sm font-semibold text-orange-700"
                  >
                    {signupMode ? 'Already have an account? Sign in' : 'New here? Create an account'}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => { setForgotMode(true); setError(''); setInfo(''); }}
                    className="text-sm font-semibold text-stone-500 underline"
                  >
                    Forgot password?
                  </button>
                </div>
              </form>
            </>
          )}

          <p className="mt-6 border-t border-stone-100 pt-4 text-xs leading-relaxed text-stone-500">
            Only Google accounts authorized by the Owner can open the Admin Panel. If you see an access-denied message,
            ask the website Owner to add your Gmail address in Admin Panel → Manage Admins.
          </p>
        </div>
      </div>
    </main>
  );
}
