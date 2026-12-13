import { useCallback, useEffect, useState } from 'react';
import { KeyRound, LoaderCircle, Plus, Shield, ShieldAlert, Trash2, UserCog } from 'lucide-react';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';

type Account = { email: string; role: 'owner' | 'admin'; created_at: string };

export function ManageAdminsPanel({ notify }: { notify: (text: string) => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [myRole, setMyRole] = useState<'owner' | 'admin' | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'owner'>('admin');
  const [busy, setBusy] = useState(false);
  const [forbidden, setForbidden] = useState(false);

  const call = useCallback(async (action: string, extra: Record<string, unknown> = {}) => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      notify('Sign in again');
      return null;
    }
    const resp = await invokeEdgeFunction<{
      error?: string;
      authorized?: boolean;
      role?: 'owner' | 'admin';
      accounts?: Account[];
      success?: boolean;
    }>('admin-auth', { action, ...extra }, session.access_token);
    const body = resp.data;
    if (!resp.ok) {
      if (resp.status === 403) setForbidden(true);
      notify(body?.error || 'Request failed');
      return null;
    }
    return body;
  }, [notify]);

  const load = useCallback(async () => {
    const whoami = await call('whoami');
    if (whoami?.authorized && whoami.role) setMyRole(whoami.role);
    const list = await call('list');
    if (list?.accounts) setAccounts(list.accounts as Account[]);
    setLoading(false);
  }, [call]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    if (!email.trim()) {
      notify('Enter an administrator email address');
      return;
    }
    if (password.length < 8) {
      notify('Set an initial password of at least 8 characters');
      return;
    }
    setBusy(true);
    const body = await call('add', { email: email.trim(), role, password });
    if (body?.success) {
      notify(`${email.trim()} is now authorized as ${role.toUpperCase()}`);
      setEmail('');
      setPassword('');
      await load();
    }
    setBusy(false);
  };

  const resetPasswordFor = async (account: Account) => {
    const nextPassword = window.prompt(
      `Enter a new password (minimum 8 characters) for ${account.email}:`
    );
    if (!nextPassword) return;
    if (nextPassword.length < 8) {
      notify('Password must be at least 8 characters long');
      return;
    }
    const body = await call('set_password', { email: account.email, password: nextPassword });
    if (body?.success) {
      notify(`Password updated for ${account.email}`);
    }
  };

  const changeRole = async (account: Account, newRole: 'owner' | 'admin') => {
    if (newRole === account.role) return;
    const body = await call('set_role', { email: account.email, role: newRole });
    if (body?.success) {
      notify(`${account.email} is now ${newRole.toUpperCase()}`);
      await load();
    }
  };

  const remove = async (account: Account) => {
    if (
      !window.confirm(
        `Remove access for ${account.email}? They will no longer be able to open the Admin Panel.`
      )
    )
      return;
    const body = await call('remove', { email: account.email });
    if (body?.success) {
      notify(`${account.email} no longer has access`);
      await load();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-8 text-stone-500">
        <LoaderCircle size={18} className="animate-spin" /> Loading administrators…
      </div>
    );
  }

  if (forbidden || myRole !== 'owner') {
    return (
      <div className="mt-8 flex items-start gap-3 rounded-3xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <ShieldAlert size={20} className="mt-0.5 shrink-0" />
        <div>
          <b>Owner access required.</b>
          <p className="mt-1">
            Only the website Owner can view and manage authorized administrators. Ask the Owner to update roles or add accounts.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div>
        <p className="text-xs font-bold uppercase tracking-[.25em] text-orange-600">Access control</p>
        <h1 className="mt-2 text-4xl font-black tracking-tight">Manage Admins</h1>
        <p className="mt-2 text-stone-500">
          Create and manage private Email &amp; Password credentials for temple administrators. Social sign-in accounts can never open the Admin Panel.
        </p>
      </div>

      <section className="mt-8 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <UserCog size={18} className="text-orange-600" /> Authorize Administrator Email
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@example.com"
            className="rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
          />
          <input
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Initial password (min 8 chars)"
            className="rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as 'admin' | 'owner')}
            className="rounded-xl border border-stone-200 px-4 py-3 font-normal outline-none focus:border-orange-500"
          >
            <option value="admin">ADMIN</option>
            <option value="owner">OWNER</option>
          </select>
          <button
            onClick={() => void add()}
            disabled={busy}
            className="flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 font-bold text-white disabled:opacity-60"
          >
            {busy ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />} Add
          </button>
        </div>
        <p className="mt-3 text-xs text-stone-500">
          Administrators sign in exclusively at the private <b>/login</b> portal using these credentials.
        </p>
      </section>

      <section className="mt-6 rounded-3xl border border-stone-200 bg-white p-6">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Shield size={18} className="text-orange-600" /> Authorized accounts
        </h2>
        <div className="mt-5 grid gap-3">
          {accounts.map((account) => (
            <div
              key={account.email}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4"
            >
              <div className="min-w-0">
                <b className="block truncate">{account.email}</b>
                <span
                  className={`mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-bold ${
                    account.role === 'owner'
                      ? 'bg-orange-100 text-orange-800'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {account.role.toUpperCase()}
                </span>
                <p className="mt-1 text-xs text-stone-400">
                  Authorized {new Date(account.created_at).toLocaleDateString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void resetPasswordFor(account)}
                  title="Set or reset password"
                  className="flex items-center gap-1.5 rounded-xl border border-stone-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-white"
                >
                  <KeyRound size={14} /> Set password
                </button>
                <select
                  value={account.role}
                  onChange={(e) => void changeRole(account, e.target.value as 'owner' | 'admin')}
                  className="rounded-xl border border-stone-200 px-3 py-2 text-sm font-semibold outline-none focus:border-orange-500"
                >
                  <option value="admin">ADMIN</option>
                  <option value="owner">OWNER</option>
                </select>
                <button
                  onClick={() => void remove(account)}
                  disabled={
                    account.role === 'owner' && accounts.filter((a) => a.role === 'owner').length === 1
                  }
                  title={
                    account.role === 'owner' && accounts.filter((a) => a.role === 'owner').length === 1
                      ? 'Cannot remove the last Owner'
                      : 'Remove access'
                  }
                  className="rounded-xl border border-red-200 p-2 text-red-600 hover:bg-red-50 disabled:opacity-40"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
          {accounts.length === 0 && <p className="text-sm text-stone-500">No authorized accounts.</p>}
        </div>
      </section>
    </>
  );
}
