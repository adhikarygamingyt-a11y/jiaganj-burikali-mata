import { useEffect, useState } from 'react';
import { Camera, Lock, LogOut, Save, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/context/AuthContext';
import { useSiteData } from '@/hooks/useSiteData';

export default function AccountPage() {
  const { user, profile, authKind, signOut, refreshProfile } = useAuth();
  const { logo } = useSiteData();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setName(profile?.full_name ?? '');
  }, [profile?.full_name]);

  const save = async () => {
    if (!user) return;
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: name.trim() || null })
      .eq('id', user.id);
    setMessage(error ? 'Could not save your profile.' : 'Profile saved.');
    if (!error) await refreshProfile();
  };

  if (!user || !profile) return null;
  const providers = Array.isArray(profile.providers) ? profile.providers : [];
  const isVerifiedAdmin = authKind === 'admin';

  return (
    <main className="min-h-screen bg-[#fff8ed] px-4 pt-10 pb-24 text-stone-900">
      <div className="mx-auto max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <a href="/" className="inline-flex items-center gap-2 font-black text-orange-800">
            <img
              src={logo}
              alt="Shri Shri Buri Kali Mata logo"
              data-testid="unified-temple-logo"
              className="h-8 w-8 rounded-full border border-orange-200 object-cover"
            />
            <span>← Back to Shri Shri Buri Kali Mata</span>
          </a>
          <div className="flex items-center gap-2">
            <a
              href={isVerifiedAdmin ? '/admin' : '/login'}
              data-testid="account-admin-portal-link"
              className="inline-flex items-center gap-1.5 rounded-xl bg-orange-600 px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-orange-700"
            >
              <Lock size={15} />
              <span>{isVerifiedAdmin ? 'Admin Panel →' : 'Admin Login →'}</span>
            </a>
            <button
              onClick={() => void signOut().then(() => window.location.replace('/'))}
              className="flex items-center gap-2 rounded-xl border border-orange-200 px-3 py-2 text-sm font-bold text-orange-700 hover:bg-orange-50"
            >
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </div>

        <section className="mt-8 rounded-3xl border border-orange-100 bg-white p-6 shadow-xl shadow-orange-900/5">
          <div className="flex items-center gap-4">
            <div className="grid h-16 w-16 place-items-center overflow-hidden rounded-2xl bg-orange-100 text-orange-700">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt="Profile" className="h-full w-full object-cover" />
              ) : (
                <Camera size={24} />
              )}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-[.2em] text-orange-600">
                Devotee Account
              </p>
              <h1 className="text-3xl font-black">Welcome, {profile.full_name || 'Devotee'}</h1>
              <p className="text-sm text-stone-500">{profile.email}</p>
            </div>
          </div>

          <div className="mt-8 grid gap-4">
            <label className="text-sm font-semibold">
              Display name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-200 px-4 py-3"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4">
              <div className="flex items-center gap-3">
                <ShieldCheck className="text-emerald-600" size={21} />
                <div>
                  <b className="block text-sm">Devotee Member</b>
                  <span className="text-sm text-stone-500">
                    {profile.status === 'active' ? 'Active account' : 'Inactive'}
                    {providers.length > 0
                      ? ` · Linked: ${providers.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(', ')}`
                      : ''}
                  </span>
                </div>
              </div>
              <button
                onClick={() => void save()}
                className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white"
              >
                <Save size={16} /> Save profile
              </button>
            </div>

            {message && <p className="text-sm font-semibold text-orange-700">{message}</p>}
          </div>
        </section>

        <div
          data-testid="devotee-portal-notice"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950"
        >
          <p>
            {isVerifiedAdmin
              ? 'You have an active Administrator session.'
              : 'You are viewing your regular Devotee Account. Admin Panel requires separate private Email & Password sign-in.'}
          </p>
          <a
            href={isVerifiedAdmin ? '/admin' : '/login'}
            className="font-bold text-orange-800 underline underline-offset-4 hover:text-orange-950"
          >
            {isVerifiedAdmin ? 'Go to Admin Panel →' : 'Open Private Admin Login →'}
          </a>
        </div>
      </div>
    </main>
  );
}
