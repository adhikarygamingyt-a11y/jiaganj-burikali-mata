import { useEffect, useState } from 'react';
import App from '@/App';
import LoginPage from '@/pages/LoginPage';
import UserLoginPage from '@/pages/UserLoginPage';
import HoursPage from '@/pages/HoursPage';
import DashboardPage from '@/pages/DashboardPage';
import AdminPage from '@/pages/AdminPage';
import AccountPage from '@/pages/AccountPage';
import { PanjikaPage } from '@/pages/PanjikaPage';
import { HelperWidget } from '@/components/HelperWidget';
import { TempleBgmPlayer } from '@/components/TempleBgmPlayer';
import { OfflineIndicator } from '@/components/OfflineIndicator';
import { useAuth } from '@/context/AuthContext';
import { invokeEdgeFunction, supabase } from '@/lib/supabase';
import { useVisitTracking } from '@/hooks/useVisitTracking';
import { initAndroidBridge } from '@/lib/androidBridge';
import { Toast, useToast } from '@/hooks/useToast';

export default function Router() {
  const path = window.location.pathname;
  const { user, authKind, loading } = useAuth();
  const { msg, show, toast } = useToast();
  const isPublicPage = !['/login', '/user-login', '/admin', '/account', '/dashboard'].some((p) =>
    path.startsWith(p)
  );
  useVisitTracking(isPublicPage ? path : '');
  const protectedAdmin = path.startsWith('/admin') || path.startsWith('/dashboard');
  const [backendAuthorized, setBackendAuthorized] = useState<boolean | null>(null);

  useEffect(() => {
    void initAndroidBridge(toast);
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!protectedAdmin && path !== '/login') return;
    if (!user || authKind !== 'admin') {
      setBackendAuthorized(false);
      if (protectedAdmin) {
        window.location.replace('/login');
      }
      return;
    }
    void (async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        setBackendAuthorized(false);
        if (protectedAdmin) window.location.replace('/login');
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
          setBackendAuthorized(false);
          if (protectedAdmin) window.location.replace('/login');
        }
      } catch {
        setBackendAuthorized(false);
        if (protectedAdmin) window.location.replace('/login');
      }
    })();
  }, [loading, user, authKind, protectedAdmin, path]);

  let page: React.ReactElement | null = <App />;
  if (path === '/login') {
    page = !loading && user && authKind === 'admin' && backendAuthorized ? <AdminPage /> : <LoginPage />;
  } else if (path === '/user-login') {
    page = <UserLoginPage />;
  } else if (path === '/hours') {
    page = <HoursPage />;
  } else if (path === '/panjika') {
    page = <PanjikaPage />;
  } else if (path === '/account') {
    page = !loading && user ? <AccountPage /> : <UserLoginPage />;
  } else if (path.startsWith('/admin')) {
    page = backendAuthorized ? <AdminPage /> : null;
  } else if (path.startsWith('/dashboard')) {
    page = backendAuthorized ? <DashboardPage /> : null;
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
