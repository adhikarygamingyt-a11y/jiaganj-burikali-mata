import { useEffect, useState } from 'react';
import { ExternalLink, Facebook, Instagram, Youtube } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useLiveCount } from '@/hooks/useLiveCount';

type Platform = 'instagram' | 'facebook' | 'youtube';
type Social = { platform: Platform; follower_count: number; profile_url: string; last_updated: string };

const platformConfig: { platform: Platform; label: string; unit: string }[] = [
  { platform: 'youtube', label: 'YouTube', unit: 'subscribers' },
  { platform: 'instagram', label: 'Instagram', unit: 'followers' },
  { platform: 'facebook', label: 'Facebook', unit: 'followers' },
];

function compactCount(value: number) {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

function fullCount(value: number) {
  return new Intl.NumberFormat('en').format(value);
}

function PlatformIcon({ platform, size }: { platform: Platform; size: number }) {
  if (platform === 'youtube') return <Youtube size={size} />;
  if (platform === 'facebook') return <Facebook size={size} />;
  return <Instagram size={size} />;
}

function LiveCounter({ count, label }: { count: number; label: string }) {
  const animated = useLiveCount(count);
  return (
    <p className="office-count">
      <span className="office-count-num">{fullCount(animated)}</span>
      <span className="office-count-label">{label}</span>
    </p>
  );
}

export function OurOffice() {
  const [items, setItems] = useState<Social[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    const { data } = await supabase.from('social_stats_cache').select('platform, follower_count, profile_url, last_updated');
    if (data) setItems(data as Social[]);
    setLoading(false);
  };

  useEffect(() => {
    void load();
    const interval = window.setInterval(() => void load(), 60000);
    const channel = supabase.channel('social-stats-feed').on('postgres_changes', { event: '*', schema: 'public', table: 'social_stats_cache' }, () => void load()).subscribe();
    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, []);

  return (
    <section id="office" className="office-section">
      <div className="head scroll-in">
        <span className="eyebrow">Our Office</span>
        <h2>Stay connected with the community</h2>
        <p>Follow our office for updates, announcements, and upcoming events.</p>
      </div>
      <div className="office-grid scroll-in">
        {platformConfig.map(({ platform, label, unit }) => {
          const item = items.find((entry) => entry.platform === platform);
          return (
            <div key={platform} className="office-card">
              <div className="office-icon">
                <PlatformIcon platform={platform} size={24} />
              </div>
              <div className="office-copy">
                <h3>{label}</h3>
                {loading ? (
                  <div className="office-skeleton" />
                ) : (
                  <LiveCounter count={item?.follower_count ?? 0} label={unit} />
                )}
              </div>
              {item?.profile_url && (
                <a href={item.profile_url} target="_blank" rel="noopener noreferrer" className="office-link" aria-label={`Open ${label}`}>
                  <ExternalLink size={18} />
                </a>
              )}
            </div>
          );
        })}
      </div>
      {!loading && items.length > 0 && (
        <p className="office-total scroll-in">
          <span className="office-total-num">
            {compactCount(items.reduce((sum, item) => sum + (item.follower_count || 0), 0))}
          </span>
          {' '}total reach across all platforms
        </p>
      )}
    </section>
  );
}
