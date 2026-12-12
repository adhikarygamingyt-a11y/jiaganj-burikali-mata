import { useEffect, useRef } from 'react';
import { DEFAULT_CONFIG, safeAudioUrl, type SiteConfig } from '@/lib/constants';
import { useSiteData } from '@/hooks/useSiteData';

/**
 * Strictly Admin-Controlled Global Background Music Engine.
 * Renders ZERO visitor-facing audio controls anywhere on the public site.
 * Automatically synchronizes play/pause, mute, loop, volume, and track URL
 * in real time via SSE from Admin Panel state.
 */
export function TempleBgmPlayer({ config: externalConfig }: { config?: SiteConfig }) {
  const { config: hookConfig } = useSiteData();
  const cfg = externalConfig ?? hookConfig;
  const bgm = cfg.bgm ?? DEFAULT_CONFIG.bgm!;

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const bgmRef = useRef(bgm);
  bgmRef.current = bgm;

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const targetUrl = safeAudioUrl(bgm.url || '/audio/temple-bgm.mp3');
    const shouldPlay = Boolean(bgm.enabled && bgm.playbackState !== 'paused' && targetUrl);

    if (targetUrl && audio.getAttribute('data-track-src') !== targetUrl) {
      audio.setAttribute('data-track-src', targetUrl);
      audio.src = targetUrl;
      audio.load();
    }

    audio.loop = bgm.loop !== false;
    audio.muted = Boolean(bgm.muted);
    audio.volume = typeof bgm.volume === 'number' ? Math.max(0, Math.min(1, bgm.volume)) : 0.45;

    if (!shouldPlay) {
      if (!audio.paused) audio.pause();
      return;
    }

    if (bgm.autoPlay !== false || bgm.playbackState === 'playing') {
      void audio.play().catch(() => {
        // Browser autoplay blocked until first interaction; listener below handles seamless unlock.
      });
    }
  }, [bgm.enabled, bgm.playbackState, bgm.muted, bgm.loop, bgm.volume, bgm.url, bgm.autoPlay]);

  useEffect(() => {
    const unlock = () => {
      const audio = audioRef.current;
      const cur = bgmRef.current;
      if (!audio || !cur.enabled || cur.playbackState === 'paused') return;
      if (audio.paused && safeAudioUrl(cur.url)) {
        void audio.play().catch(() => {});
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };
  }, []);

  return (
    <audio
      ref={audioRef}
      preload="auto"
      aria-hidden="true"
      data-testid="global-admin-bgm-audio"
      style={{ display: 'none' }}
    />
  );
}
