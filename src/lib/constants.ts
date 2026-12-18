export interface BgmTrack {
  id: string;
  title: string;
  url: string;
  source?: 'preset' | 'custom' | 'url';
  mimeType?: string;
}

export interface SiteConfig {
  notice: string;
  lead: string;
  near: { t: string; p: string }[];
  priest: string;
  assistant: string;
  amavasya: { date: string; time: string; note: string };
  pujaLabel: string;
  pujaAt: string;
  email: string;
  phone: string;
  address: string;
  mapUrl: string;
  social: {
    facebook: string;
    youtube: string;
    instagram: string;
    whatsapp: string;
    telegram: string;
    x: string;
  };
  videos: { title: string; url: string }[];
  about: string;
  templeHours: { open: string; close: string; note: string };
  bgm?: {
    enabled: boolean;
    playbackState: 'playing' | 'paused';
    muted: boolean;
    loop: boolean;
    volume: number;
    autoPlay: boolean;
    activeTrackId: string;
    title: string;
    url: string;
    tracks: BgmTrack[];
  };
}

export interface GalleryItem {
  id: string;
  title: string;
  data: string;
  created_at: number;
}

export interface FeedbackEntry {
  id: string;
  name: string;
  contact: string;
  rating: number;
  message: string;
  created_at: number;
}

export const MAPQ = 'Buri+Kali+Mata+Jiaganj+Murshidabad+West+Bengal';
export const DEFAULT_TEMPLE_LOGO = '/1791452453929.png';

export function resolveTempleLogo(candidate?: string | null): string {
  const trimmed = typeof candidate === 'string' ? candidate.trim() : '';
  return trimmed || DEFAULT_TEMPLE_LOGO;
}

export const DEFAULT_CONFIG: SiteConfig = {
  notice:
    'অমাবস্যা পূজা · Amavasya puja starts at 1:00 PM on Saturday, 10 October 2026. Everyone is welcome. জয় মা!',
  lead:
    'জিয়াগঞ্জের বুড়িকালিকা মাতার পবিত্র দরবার। Welcome, devotees. Here you will find puja dates, how to reach the temple, photos and videos from our celebrations and a way to write to the committee.',
  near: [
    {
      t: 'Jain temples of Jiaganj',
      p: "Jiaganj is one of West Bengal's Jain pilgrimage centres. Sri Sambhavnath temple was built in the 1850s.",
    },
    {
      t: 'Baranagar terracotta temples',
      p: 'North of Azimganj, known for terracotta and stucco work, including the Char Bangla complex and Gangeshwar temple.',
    },
    {
      t: 'Kiriteswari, Kiritkona',
      p: 'A famous Kali shrine in the Murshidabad area, described as the oldest temple in the district.',
    },
    {
      t: 'Baluchari weaving',
      p: "Jiaganj's old name, Baluchar, lives on in the famous silk sarees. The twin towns are still hubs of weaving.",
    },
  ],
  priest: 'রবীন্দ্রনাথ চক্রবর্তী (রবি) · Rabindra Nath Chakroborty (Robi)',
  assistant: 'অর্ণব অধিকারী (রনি) · Arnab Adhikari (Roni)',
  amavasya: {
    date: '2026-10-10',
    time: '1:00 PM',
    note: 'Amavasya puja at the temple. Come with flowers and offerings for the Mother. Our priests will conduct the puja.',
  },
  pujaLabel: 'Kali Puja 2026 · Nishita Kaal (approx.)',
  pujaAt: '2026-11-08T23:44',
  email: 'burikalimatabusiness@gmail.com',
  phone: '8170847192',
  address: 'Jiaganj, Murshidabad, West Bengal 742123',
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=' + MAPQ,
  social: {
    facebook: 'https://www.facebook.com/share/1FLi4zML5Z/',
    youtube: 'https://youtube.com/@jiaganj_burikali_mata?si=W_qYosxd1I6n4gIV',
    instagram: 'https://www.instagram.com/jiaganj_burikali_mata/',
    whatsapp: '',
    telegram: '',
    x: '',
  },
  videos: [
    {
      title: 'জয় বুড়ি কালী মাতা | মা সবার মঙ্গল করুক',
      url: 'https://www.youtube.com/watch?v=9zhZf85YQZs',
    },
    {
      title: 'মা সবার মঙ্গল করুক',
      url: 'https://www.youtube.com/watch?v=zpRztDo_2KM',
    },
    {
      title: 'মা সবার মঙ্গল করুক',
      url: 'https://www.youtube.com/watch?v=t9BEwOcu5pQ',
    },
    {
      title: 'মা সবার মঙ্গল করুক',
      url: 'https://www.youtube.com/watch?v=lyM5vwNkXUg',
    },
    {
      title: 'বুড়ি মা',
      url: 'https://www.youtube.com/watch?v=LIIPXOULJdU',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=_ODyOfO1NRg',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=hP8NFNK2Sv4',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=VcvD37IbGLc',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=Rw8-eNmfA6o',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=3hrcVQ-0Quk',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=YZBfGfwk-iE',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=lbNv9paPqms',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=rfKmMaiCMHg',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=PUIyde0aDGM',
    },
    {
      title: 'বুড়িমা',
      url: 'https://www.youtube.com/watch?v=7SDwb27JPzI',
    },
  ],
  templeHours: {
    open: '5:00 AM',
    close: '9:00 PM',
    note: 'Open every day. Morning aarti at 6:00 AM, evening aarti at 6:30 PM. Special timings on Amavasya and Kali Puja.',
  },
  about:
    'শ্রী শ্রী বুড়ি কালী মাতা জিয়াগঞ্জের ভক্তদের হৃদয়ের মা। বছরের পর বছর এখানে মায়ের কাছে প্রার্থনা, আরতি আর উৎসবে মানুষ একসঙ্গে মিলিত হন।\n\nShri Shri Buri Kali Mata is the Mother worshipped by devotees of Jiaganj in Murshidabad. Families come to offer flowers, light lamps and join the aarti, and the whole town gathers for the great night of Kali Puja.\n\nKali, the dark Mother, is worshipped as the one who removes fear and ignorance. Red hibiscus, sweets and lamps are the traditional offerings, and the main worship takes place at midnight on the new moon of Kartik.',
  bgm: {
    enabled: true,
    playbackState: 'playing',
    muted: false,
    loop: true,
    volume: 0.45,
    autoPlay: true,
    activeTrackId: 'preset-temple',
    title: 'শান্তিপূর্ণ মন্দির আরতি ও তানপুরা (Peaceful Temple Drone)',
    url: '/audio/temple-bgm.mp3',
    tracks: [
      {
        id: 'preset-temple',
        title: 'শান্তিপূর্ণ মন্দির আরতি ও তানপুরা (Peaceful Temple Drone)',
        url: '/audio/temple-bgm.mp3',
        source: 'preset',
        mimeType: 'audio/mpeg',
      },
      {
        id: 'preset-kali',
        title: 'বুড়িকালিকা মাতার ধ্যান ও ভক্তি সুর (Burikalika Mata Meditation)',
        url: '/audio/kali-meditation-bgm.mp3',
        source: 'preset',
        mimeType: 'audio/mpeg',
      },
      {
        id: 'preset-aarti',
        title: 'প্রভাতী শঙ্খ ও আরতি ঘণ্টা (Morning Aarti Chimes)',
        url: '/audio/aarti-chimes-bgm.mp3',
        source: 'preset',
        mimeType: 'audio/mpeg',
      },
    ],
  },
};

export function mergeConfig(base: SiteConfig, over: Partial<SiteConfig>): SiteConfig {
  const o: SiteConfig = JSON.parse(JSON.stringify(base));
  if (!over) return o;
  if (over.lead !== undefined) o.lead = over.lead;
  if (over.notice !== undefined) o.notice = over.notice;
  if (over.pujaLabel !== undefined) o.pujaLabel = over.pujaLabel;
  if (over.pujaAt !== undefined) o.pujaAt = over.pujaAt;
  if (over.email !== undefined) o.email = over.email;
  if (over.phone !== undefined) o.phone = over.phone;
  if (over.address !== undefined) o.address = over.address;
  if (over.mapUrl !== undefined) o.mapUrl = over.mapUrl;
  if (over.priest !== undefined) o.priest = over.priest;
  if (over.assistant !== undefined) o.assistant = over.assistant;
  if (over.about !== undefined) o.about = over.about;
  if (over.templeHours && typeof over.templeHours === 'object') {
    (Object.keys(o.templeHours) as (keyof typeof o.templeHours)[]).forEach((s) => {
      if (typeof over.templeHours![s] === 'string') o.templeHours[s] = over.templeHours![s];
    });
  }
  if (over.social && typeof over.social === 'object') {
    (Object.keys(o.social) as (keyof typeof o.social)[]).forEach((s) => {
      if (typeof over.social![s] === 'string') o.social[s] = over.social![s];
    });
  }
  if (over.amavasya && typeof over.amavasya === 'object') {
    (Object.keys(o.amavasya) as (keyof typeof o.amavasya)[]).forEach((s) => {
      if (typeof over.amavasya![s] === 'string') o.amavasya[s] = over.amavasya![s];
    });
  }
  if (Array.isArray(over.near)) {
    o.near = over.near.filter((v) => v && typeof v.t === 'string');
  }
  if (Array.isArray(over.videos)) {
    o.videos = over.videos.filter((v) => v && typeof v.url === 'string');
  }
  if (over.bgm && typeof over.bgm === 'object' && o.bgm) {
    if (typeof over.bgm.enabled === 'boolean') o.bgm.enabled = over.bgm.enabled;
    if (over.bgm.playbackState === 'playing' || over.bgm.playbackState === 'paused') {
      o.bgm.playbackState = over.bgm.playbackState;
    }
    if (typeof over.bgm.muted === 'boolean') o.bgm.muted = over.bgm.muted;
    if (typeof over.bgm.loop === 'boolean') o.bgm.loop = over.bgm.loop;
    if (typeof over.bgm.autoPlay === 'boolean') o.bgm.autoPlay = over.bgm.autoPlay;
    if (typeof over.bgm.volume === 'number' && Number.isFinite(over.bgm.volume)) {
      o.bgm.volume = Math.max(0, Math.min(1, over.bgm.volume));
    }
    if (typeof over.bgm.activeTrackId === 'string' && over.bgm.activeTrackId.trim()) {
      o.bgm.activeTrackId = over.bgm.activeTrackId;
    }
    if (typeof over.bgm.title === 'string') o.bgm.title = over.bgm.title;
    if (typeof over.bgm.url === 'string' && over.bgm.url.trim()) o.bgm.url = over.bgm.url;
    if (Array.isArray(over.bgm.tracks) && over.bgm.tracks.length > 0) {
      o.bgm.tracks = over.bgm.tracks.filter((t) => t && typeof t.id === 'string' && typeof t.url === 'string');
    }
  }
  return o;
}

export function safeAudioUrl(u: string): string {
  const s = (u || '').trim();
  if (!s) return '';
  if (s.startsWith('/audio/') || s.startsWith('/api/bgm/file/')) return s;
  if (s.startsWith('data:audio/')) return s;
  return safeUrl(s);
}

export function safeUrl(u: string): string {
  try {
    const x = new URL(u);
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch {
    return '';
  }
}

export interface VideoEmbed {
  embedUrl: string;
  thumbnail: string;
  host: string;
  isEmbeddable: boolean;
  watchUrl: string;
}

export function parseVideoUrl(raw: string): VideoEmbed | null {
  const u = safeUrl(raw);
  if (!u) return null;
  let parsed: URL;
  try {
    parsed = new URL(u);
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\./, '');
  if (host === 'youtube.com' || host === 'm.youtube.com') {
    const v = parsed.searchParams.get('v');
    if (v) {
      return {
        embedUrl: `https://www.youtube.com/embed/${v}`,
        thumbnail: `https://img.youtube.com/vi/${v}/hqdefault.jpg`,
        host: 'YouTube',
        isEmbeddable: true,
        watchUrl: u,
      };
    }
    if (parsed.pathname.startsWith('/embed/')) {
      const id = parsed.pathname.split('/')[2];
      if (id) {
        return {
          embedUrl: u,
          thumbnail: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
          host: 'YouTube',
          isEmbeddable: true,
          watchUrl: u,
        };
      }
    }
  }
  if (host === 'youtu.be') {
    const id = parsed.pathname.replace('/', '').split('/')[0];
    if (id) {
      return {
        embedUrl: `https://www.youtube.com/embed/${id}`,
        thumbnail: `https://img.youtube.com/vi/${id}/hqdefault.jpg`,
        host: 'YouTube',
        isEmbeddable: true,
        watchUrl: u,
      };
    }
  }
  if (host === 'facebook.com' || host === 'm.facebook.com' || host === 'web.facebook.com') {
    return {
      embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(u)}&show_text=false`,
      thumbnail: '',
      host: 'Facebook',
      isEmbeddable: true,
      watchUrl: u,
    };
  }
  if (host === 'instagram.com') {
    return {
      embedUrl: `https://www.instagram.com${parsed.pathname}/embed`,
      thumbnail: '',
      host: 'Instagram',
      isEmbeddable: true,
      watchUrl: u,
    };
  }
  if (host === 'vimeo.com') {
    const id = parsed.pathname.replace('/', '').split('/')[0];
    if (id) {
      return {
        embedUrl: `https://player.vimeo.com/video/${id}`,
        thumbnail: '',
        host: 'Vimeo',
        isEmbeddable: true,
        watchUrl: u,
      };
    }
  }
  return {
    embedUrl: '',
    thumbnail: '',
    host,
    isEmbeddable: false,
    watchUrl: u,
  };
}

export function shrinkImage(file: File, max: number, q: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onerror = () => reject(new Error('read'));
    fr.onload = () => {
      const im = new Image();
      im.onerror = () => reject(new Error('image'));
      im.onload = () => {
        const s = Math.min(1, max / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * s);
        c.height = Math.round(im.height * s);
        c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
        let out = c.toDataURL('image/jpeg', q);
        while (out.length > 300000 && q > 0.35) {
          q -= 0.1;
          out = c.toDataURL('image/jpeg', q);
        }
        out.length > 340000 ? reject(new Error('big')) : resolve(out);
      };
      im.src = fr.result as string;
    };
    fr.readAsDataURL(file);
  });
}
