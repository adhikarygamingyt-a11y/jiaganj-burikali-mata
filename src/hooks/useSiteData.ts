import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { DEFAULT_CONFIG, mergeConfig } from '@/lib/constants';
import type { SiteConfig, GalleryItem } from '@/lib/supabase';
import { syncSiteConfigToFirestore, syncSiteLogoToFirestore } from '@/firebase';
import { syncSiteConfigToFirestore, syncSiteLogoToFirestore } from '@/firebase';

export function useSiteData() {
  const [config, setConfig] = useState<SiteConfig>(DEFAULT_CONFIG);
  const [logo, setLogo] = useState('');
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let configUnsub: (() => void) | null = null;
    let logoUnsub: (() => void) | null = null;
    let galleryUnsub: (() => void) | null = null;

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

        if (logoRes.data?.data && typeof logoRes.data.data === 'string') {
          setLogo(logoRes.data.data);
        }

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
              if (d?.data && typeof d.data === 'string') setLogo(d.data);
              else setLogo('');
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
    const { error } = await supabase
      .from('site_logo')
      .upsert({ id: 1, data });
    if (error) throw error;
    setLogo(data);
    void syncSiteLogoToFirestore(data).catch(() => {});
  }, []);

  const deleteLogo = useCallback(async () => {
    const { error } = await supabase.from('site_logo').delete().eq('id', 1);
    if (error) throw error;
    setLogo('');
  }, []);

  return { config, logo, gallery, loading, setConfig, saveConfig, saveLogo, deleteLogo };
}
