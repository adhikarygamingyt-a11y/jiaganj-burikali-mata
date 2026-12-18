import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { DEFAULT_CONFIG, DEFAULT_TEMPLE_LOGO, mergeConfig, resolveTempleLogo } from '@/lib/constants';
import type { SiteConfig, GalleryItem } from '@/lib/supabase';
import { syncSiteConfigToFirestore, syncSiteLogoToFirestore } from '@/firebase';

const LOGO_UPDATED_EVENT = 'bkm:site-logo-updated';

export function syncBrowserFavicon(logoUrl: string) {
  if (typeof document === 'undefined') return;
  const resolved = resolveTempleLogo(logoUrl);
  const iconLinks = document.querySelectorAll<HTMLLinkElement>(
    'link[rel="icon"], link[rel="apple-touch-icon"]'
  );
  iconLinks.forEach((link) => {
    if (link.getAttribute('href') !== resolved) {
      link.setAttribute('href', resolved);
    }
  });
}

function broadcastLogoInTab(logoUrl: string) {
  const resolved = resolveTempleLogo(logoUrl);
  syncBrowserFavicon(resolved);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<string>(LOGO_UPDATED_EVENT, { detail: resolved }));
  }
}

export function useSiteData() {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [logo, setLogo] = useState<string>(DEFAULT_TEMPLE_LOGO);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let configUnsub: (() => void) | null = null;
    let logoUnsub: (() => void) | null = null;
    let galleryUnsub: (() => void) | null = null;

    const handleLocalLogoEvent = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      const resolved = resolveTempleLogo(detail);
      setLogo(resolved);
      syncBrowserFavicon(resolved);
    };

    window.addEventListener(LOGO_UPDATED_EVENT, handleLocalLogoEvent);

    (async () => {
      try {
        const [cfgRes, logoRes, galRes] = await Promise.all([
          supabase.from('site_config').select('config').eq('id', 1).maybeSingle(),
          supabase.from('site_logo').select('data').eq('id', 1).maybeSingle(),
          supabase.from('gallery').select('*').order('created_at', { ascending: false }).limit(60),
        ]);

        if (cfgRes.data?.config) {
          setConfig(mergeConfig(DEFAULT_CONFIG, cfgRes.data.config as Partial<SiteConfig>));
        }

        const initialLogo = resolveTempleLogo(
          typeof logoRes.data?.data === 'string' ? logoRes.data.data : null
        );
        setLogo(initialLogo);
        syncBrowserFavicon(initialLogo);

        if (galRes.data) setGallery(galRes.data as GalleryItem[]);

        const cfgChannel = supabase
          .channel('site-config-changes')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'site_config' },
            (payload) => {
              if (payload.new && (payload.new as { config?: unknown }).config) {
                setConfig(mergeConfig(DEFAULT_CONFIG, (payload.new as { config: Partial<SiteConfig> }).config));
              }
            }
          )
          .subscribe();
        configUnsub = () => supabase.removeChannel(cfgChannel);

        const logoChannel = supabase
          .channel('site-logo-changes')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'site_logo' },
            (payload) => {
              const d = payload.new as { data?: string } | null;
              const nextLogo = resolveTempleLogo(typeof d?.data === 'string' ? d.data : null);
              setLogo(nextLogo);
              syncBrowserFavicon(nextLogo);
            }
          )
          .subscribe();
        logoUnsub = () => supabase.removeChannel(logoChannel);

        const galChannel = supabase
          .channel('gallery-changes')
          .on(
            'postgres_changes',
            { event: 'INSERT', schema: 'public', table: 'gallery' },
            (payload) => {
              const item = payload.new as GalleryItem;
              setGallery((prev) => [item, ...prev].slice(0, 60));
            }
          )
          .on(
            'postgres_changes',
            { event: 'DELETE', schema: 'public', table: 'gallery' },
            (payload) => {
              const old = payload.old as { id: string };
              setGallery((prev) => prev.filter((g) => g.id !== old.id));
            }
          )
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'gallery' },
            (payload) => {
              const updated = payload.new as GalleryItem;
              setGallery((prev) => prev.map((g) => (g.id === updated.id ? updated : g)));
            }
          )
          .subscribe();
        galleryUnsub = () => supabase.removeChannel(galChannel);
      } catch {
        // use defaults
      } finally {
        setLoading(false);
      }
    })();

    return () => {
      window.removeEventListener(LOGO_UPDATED_EVENT, handleLocalLogoEvent);
      configUnsub?.();
      logoUnsub?.();
      galleryUnsub?.();
    };
  }, []);

  const saveConfig = useCallback(async (newConfig: SiteConfig) => {
    const { error } = await supabase
      .from('site_config')
      .upsert({ id: 1, config: newConfig });
    if (error) throw error;
    setConfig(newConfig);
    void syncSiteConfigToFirestore(newConfig as unknown as Record<string, unknown>).catch(() => {});
  }, []);

  const saveLogo = useCallback(async (data: string) => {
    const resolved = resolveTempleLogo(data);
    const { error } = await supabase
      .from('site_logo')
      .upsert({ id: 1, data: resolved });
    if (error) throw error;
    setLogo(resolved);
    broadcastLogoInTab(resolved);
    void syncSiteLogoToFirestore(resolved).catch(() => {});
  }, []);

  const deleteLogo = useCallback(async () => {
    const { error } = await supabase
      .from('site_logo')
      .upsert({ id: 1, data: DEFAULT_TEMPLE_LOGO });
    if (error) throw error;
    setLogo(DEFAULT_TEMPLE_LOGO);
    broadcastLogoInTab(DEFAULT_TEMPLE_LOGO);
    void syncSiteLogoToFirestore(DEFAULT_TEMPLE_LOGO).catch(() => {});
  }, []);

  return { config, logo, gallery, loading, setConfig, saveConfig, saveLogo, deleteLogo };
}
