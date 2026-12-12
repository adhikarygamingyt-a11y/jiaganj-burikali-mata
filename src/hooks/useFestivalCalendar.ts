import { useCallback, useEffect, useState } from 'react';
import { apiBaseUrl } from '@/lib/supabase';
import { fetchPublicFestivalSettingsFromFirestore, subscribePublicFestivalOverrides } from '@/firebase';
import { getIstClockSnapshot } from '@/lib/istClock';

export type FestivalCategory =
  | 'temple_puja'
  | 'festival'
  | 'amavasya'
  | 'purnima'
  | 'brata'
  | 'sankranti';

export interface FestivalSettingsDto {
  autoUpdateEnabled: boolean;
  bannerVisible: boolean;
  aiEnrichmentEnabled: boolean;
  customAnnouncement: string;
  specialAnnouncement: string;
  lastSyncedAt: string | null;
  lastSyncSource: string | null;
}

export interface FestivalOverrideDto {
  id: string;
  festivalKey: string;
  titleBn: string;
  titleEn: string;
  date: string;
  pujaTimeIst: string;
  tithiBn: string;
  pakshaBn: string;
  category: FestivalCategory;
  customMessage: string;
  isManualOverride: boolean;
  locked: boolean;
  visible: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutomatedFestivalItemDto {
  id: string;
  festivalKey: string;
  titleBn: string;
  titleEn: string;
  bannerHeadline: string;
  date: string;
  englishDateFormatted: string;
  bengaliDateFull: string;
  weekdayBn: string;
  pujaTimeIst: string;
  targetIsoIst: string;
  tithiBn: string;
  tithiEndTimeIst: string;
  pakshaBn: string;
  nakshatraBn: string;
  category: FestivalCategory;
  description: string;
  isManualOverride: boolean;
  locked: boolean;
  isToday: boolean;
  priority: number;
  source: string;
}

export interface FestivalCalendarSnapshotDto {
  generatedAt: string;
  istDate: string;
  source: string;
  verified: boolean;
  fallbackUsed: boolean;
  upcomingBanner: AutomatedFestivalItemDto | null;
  nextAmavasya: AutomatedFestivalItemDto | null;
  nextMajorPuja: AutomatedFestivalItemDto | null;
  trackedFestivals: AutomatedFestivalItemDto[];
}

export const DEFAULT_FESTIVAL_SETTINGS_CLIENT: FestivalSettingsDto = {
  autoUpdateEnabled: true,
  bannerVisible: true,
  aiEnrichmentEnabled: true,
  customAnnouncement: '',
  specialAnnouncement: '',
  lastSyncedAt: null,
  lastSyncSource: 'West Bengal Astronomical Panchang (IST)',
};

export function useFestivalCalendar() {
  const [settings, setSettings] = useState<FestivalSettingsDto>(DEFAULT_FESTIVAL_SETTINGS_CLIENT);
  const [overrides, setOverrides] = useState<FestivalOverrideDto[]>([]);
  const [calendar, setCalendar] = useState<FestivalCalendarSnapshotDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const todayIstYmd = getIstClockSnapshot().ymd;

  const refresh = useCallback(async () => {
    try {
      const resp = await fetch(`${apiBaseUrl}/api/festivals/upcoming`);
      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }
      const data = (await resp.json()) as {
        settings?: FestivalSettingsDto;
        overrides?: FestivalOverrideDto[];
        calendar?: FestivalCalendarSnapshotDto;
      };
      if (data.settings) setSettings(data.settings);
      if (Array.isArray(data.overrides)) setOverrides(data.overrides);
      if (data.calendar) setCalendar(data.calendar);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load festival calendar');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh, todayIstYmd]);

  // Listen to SSE realtime updates from backend admin panel
  useEffect(() => {
    const es = new EventSource(`${apiBaseUrl}/api/realtime`);

    const onDbChange = (e: MessageEvent) => {
      try {
        const msg = JSON.parse(e.data) as {
          table?: string;
          new?: {
            settings?: FestivalSettingsDto;
            calendar?: FestivalCalendarSnapshotDto;
          };
        };
        if (msg.table === 'festival_settings' || msg.table === 'festival_overrides') {
          if (msg.new?.settings) setSettings(msg.new.settings);
          if (msg.new?.calendar) {
            setCalendar(msg.new.calendar);
          } else {
            void refresh();
          }
        } else if (msg.table === 'temple_special_hours') {
          void refresh();
        }
      } catch {
        // Ignore malformed event payloads
      }
    };

    es.addEventListener('db_change', onDbChange);
    return () => {
      es.removeEventListener('db_change', onDbChange);
      es.close();
    };
  }, [refresh]);

  // Optional Firestore announcement overlay if mirrored in cloud database
  useEffect(() => {
    let active = true;
    void fetchPublicFestivalSettingsFromFirestore().then((remote) => {
      if (!active || !remote) return;
      setSettings((prev) => ({
        ...prev,
        ...(typeof remote.bannerVisible === 'boolean' ? { bannerVisible: remote.bannerVisible } : {}),
        ...(typeof remote.autoUpdateEnabled === 'boolean'
          ? { autoUpdateEnabled: remote.autoUpdateEnabled }
          : {}),
        ...(typeof remote.customAnnouncement === 'string' && remote.customAnnouncement
          ? { customAnnouncement: remote.customAnnouncement }
          : {}),
        ...(typeof remote.specialAnnouncement === 'string' && remote.specialAnnouncement
          ? { specialAnnouncement: remote.specialAnnouncement }
          : {}),
      }));
    });

    const unsub = subscribePublicFestivalOverrides(() => {
      void refresh();
    });

    return () => {
      active = false;
      unsub();
    };
  }, [refresh]);

  return {
    settings,
    overrides,
    calendar,
    loading,
    error,
    refresh,
  };
}
