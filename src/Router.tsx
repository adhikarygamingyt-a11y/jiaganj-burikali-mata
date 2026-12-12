import { useEffect, useState } from 'react';
import App from '@/App';
import LoginPage from '@/pages/LoginPage';
import HoursPage from '@/pages/HoursPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminPage from '@/pages/AdminPage';
import AccountPage from '@/pages/AccountPage';
import { PanjikaPage } from '@/pages/PanjikaPage';
import { HelperWidget } from '@/components/HelperWidget';
import { TempleBgmPlayer } from '@/components/TempleBgmPlayer';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { useAuth } from '@/context/AuthContext';
import { ADMIN_EMAILS } from '@/lib/constants';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';
import { useVisitTracking } from '@/hooks/useVisitTracking';
import { initAndroidBridge } from '@/lib/androidBridge';
import { Toast, useToast } from '@/hooks/useToast';

export default function Router() {
  const path = window.location.pathname;
  const { user, profile, loading } = useAuth();
  const { msg, show, toast } = useToast();
  const isPublicPage = !['/login', '/admin', '/account', '/dashboard'].some((p) => path.startsWith(p));
  useVisitTracking(isPublicPage ? path : '');
  const protectedAdmin = path.startsWith('/admin');
  const isAdminEmail = (email?: string) => !!email && ADMIN_EMAILS.includes(email.toLowerCase());
  const isAdminRole = !!profile && ['admin', 'owner'].includes(profile.role) && profile.status === 'active';
  const [backendAuthorized, setBackendAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    void initAndroidBridge(toast);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!protectedAdmin) return;
    if (!user) {
      window.location.replace('/login');
      return;
    }
    if (isAdminRole || isAdminEmail(user.email)) {
      setBackendAuthorized(true);
      return;
    }
    void (async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        window.location.replace('/login');
        return;
      }
      try {
        const resp = await invokeEdgeFunction<{ authorized?: boolean }>(
          'admin-auth',
          { action: 'whoami' },
          session.access_token
        );
        if (resp.ok && resp.data?.authorized) {
          setBackendAuthorized(true);
        } else {
          window.location.replace('/login');
        }
      } catch {
        window.location.replace('/login');
      }
    })();
  }, [loading, user, profile, protectedAdmin, isAdminRole]);

  let page: React.ReactElement | null = <App />;
  if (path === '/login') {
    if (!loading && user && (isAdminRole || isAdminEmail(user.email) || backendAuthorized)) {
      page = <AdminPage />;
    } else {
      page = <LoginPage />;
    }
  } else if (path === '/hours') {
    page = <HoursPage />;
  } else if (path === '/panjika') {
    page = <PanjikaPage />;
  } else if (path === '/account') {
    page = user ? <AccountPage /> : <LoginPage />;
  } else if (protectedAdmin) {
    page = backendAuthorized || isAdminRole || isAdminEmail(user?.email) ? <AdminPage /> : null;
  } else if (path.startsWith('/dashboard')) {
    page = <DashboardPage />;
  }

  return (
    <>
      {page}
      {isPublicPage && <TempleBgmPlayer />}
      <HelperWidget />
      <OfflineIndicator />
      <Toast msg={msg} show={show} />
    </>
  );
}
