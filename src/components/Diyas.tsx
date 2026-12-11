import { useState } from 'react';

const BENGALI_NUMS = '০১২৩৪৫৬৭৮৯';

function toBengali(n: number): string {
  return String(n).split('').map((c) => BENGALI_NUMS[+c]).join('');
}

export function Diyas() {
  const [litCount, setLitCount] = useState(0);
  const [lit, setLit] = useState<boolean[]>(() => Array(7).fill(false));

  const toggle = (i: number) => {
    setLit((prev) => {
      const next = [...prev];
      next[i] = !next[i];
      setLitCount(next.filter(Boolean).length);
      return next;
    });
  };

  const countText = litCount > 0
    ? `আপনি ${toBengali(litCount)}টি প্রদীপ জ্বালিয়েছেন`
    : 'কোনো প্রদীপ জ্বলেনি';

  return (
    <>
      <div className="diyas">
        {lit.map((on, i) => (
          <button
            key={i}
            type="button"
            className={`diya ${on ? 'lit' : ''}`}
            aria-pressed={on}
            aria-label={`Light diya ${i + 1}`}
            onClick={() => toggle(i)}
          >
            <svg viewBox="0 0 46 56" aria-hidden="true">
              <circle className="glow" cx="23" cy="26" r="26" fill="#e6b250" opacity={0.18} />
              <path className="flame" d="M23 4C29 14 32 20 23 30C14 20 17 14 23 4Z" fill="#ffb53d" />
              <path className="flame" d="M23 14C26 19 27 23 23 28C19 23 20 19 23 14Z" fill="#fff1c2" />
              <path d="M4 34H42C42 46 34 52 23 52C12 52 4 46 4 34Z" fill="#8d1420" stroke="#e6b250" strokeWidth="2" />
            </svg>
          </button>
        ))}
      </div>
      <small>{countText}</small>
    </>
  );
}
