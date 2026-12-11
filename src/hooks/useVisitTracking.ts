import { useEffect } from 'react';
import { supabase } from '@/lib/supabase';

// Records one anonymous page visit per browser session per path.
// No personal data is stored — only the page path and timestamp.
export function useVisitTracking(path: string) {
  useEffect(() => {
    if (!path) return;
    const key = `visit-${path}`;
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    void supabase.from('site_visits').insert({ path });
  }, [path]);
}
