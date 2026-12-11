export interface RegularHour {
  id?: string;
  day_of_week: number;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
  updated_at?: string;
}

export interface SpecialHour {
  id?: string;
  date: string;
  label: string;
  open_time: string | null;
  close_time: string | null;
  is_closed: boolean;
  special_notice: string | null;
  created_by?: string | null;
  updated_at?: string;
}

export interface TempleStatus {
  isOpen: boolean;
  openTime: string | null;
  closeTime: string | null;
  notice: string | null;
  label: string | null;
}

export function formatTime(time: string | null) {
  if (!time) return 'Closed';
  const [hour, minute] = time.slice(0, 5).split(':').map(Number);
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getTempleStatus(
  specialHours: SpecialHour[],
  regularHours: RegularHour[],
  now = new Date()
): TempleStatus {
  const iso = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const special = specialHours.find((entry) => entry.date === iso);
  const weekdayStr = new Intl.DateTimeFormat('en-US', {
    weekday: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(now);
  const dayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  const dayIdx = dayMap[weekdayStr] ?? now.getDay();
  const regular = regularHours.find((entry) => entry.day_of_week === dayIdx);
  const chosen = special ?? regular;
  if (!chosen || chosen.is_closed || !chosen.open_time || !chosen.close_time) {
    return {
      isOpen: false,
      openTime: chosen?.open_time ?? null,
      closeTime: chosen?.close_time ?? null,
      notice: special?.special_notice ?? null,
      label: special?.label ?? null,
    };
  }
  const time = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(now);
  const current = time.replace(':', '');
  const open = chosen.open_time.slice(0, 5).replace(':', '');
  const close = chosen.close_time.slice(0, 5).replace(':', '');
  return {
    isOpen: current >= open && current < close,
    openTime: chosen.open_time,
    closeTime: chosen.close_time,
    notice: special?.special_notice ?? null,
    label: special?.label ?? null,
  };
}
