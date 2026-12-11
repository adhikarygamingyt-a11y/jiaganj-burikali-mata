import { useEffect, useState } from 'react';

export function useCountdown(targetISO: string) {
  const [timeLeft, setTimeLeft] = useState({ d: 0, h: 0, m: 0, s: 0, valid: false });

  useEffect(() => {
    const iso = targetISO.length === 16 ? targetISO + ':00+05:30' : targetISO;
    const target = new Date(iso).getTime();

    if (isNaN(target)) {
      setTimeLeft({ d: 0, h: 0, m: 0, s: 0, valid: false });
      return;
    }

    function tick() {
      let diff = target - Date.now();
      if (diff < 0) diff = 0;
      const s = Math.floor(diff / 1000);
      setTimeLeft({
        d: Math.floor(s / 86400),
        h: Math.floor((s % 86400) / 3600),
        m: Math.floor((s % 3600) / 60),
        s: s % 60,
        valid: true,
      });
    }

    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [targetISO]);

  return timeLeft;
}
