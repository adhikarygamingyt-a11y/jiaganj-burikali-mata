export function TempleMap() {
  return (
    <svg
      viewBox="0 0 480 300"
      role="img"
      aria-label="Schematic map: Azimganj on the west bank and Jiaganj on the east bank of the Bhagirathi river, with the temple marker in Jiaganj"
    >
      <rect width="480" height="300" rx="12" fill="#150b0f" />
      <g stroke="#2a1620" strokeWidth="1">
        <path d="M0 60H480M0 120H480M0 180H480M0 240H480M80 0V300M160 0V300M240 0V300M320 0V300M400 0V300" />
      </g>
      <path d="M232 -10C200 60 270 110 236 170C206 224 262 262 240 312" fill="none" stroke="#3b5f8a" strokeWidth="30" strokeLinecap="round" opacity="0.55" />
      <path d="M232 -10C200 60 270 110 236 170C206 224 262 262 240 312" fill="none" stroke="#6fa0d6" strokeWidth="2" strokeDasharray="3 7" opacity="0.8" />
      <text x="258" y="40" fill="#8fb6e2" fontSize="13" fontFamily="Marcellus,serif" letterSpacing="2">BHAGIRATHI</text>
      <text x="60" y="150" fill="#b9a495" fontSize="15" fontFamily="Marcellus,serif">Azimganj</text>
      <text x="60" y="168" fill="#7d6a62" fontSize="11" fontFamily="Hind Siliguri,sans-serif">west bank</text>
      <text x="330" y="190" fill="#e6b250" fontSize="15" fontFamily="Marcellus,serif">Jiaganj</text>
      <text x="330" y="208" fill="#7d6a62" fontSize="11" fontFamily="Hind Siliguri,sans-serif">east bank</text>
      <g transform="translate(318 140)">
        <circle r="22" fill="#d6212d" opacity="0.25">
          <animate attributeName="r" values="14;28;14" dur="2.6s" repeatCount="indefinite" />
        </circle>
        <path d="M0 -20C-11 -20 -16 -12 -16 -5C-16 6 0 20 0 20C0 20 16 6 16 -5C16 -12 11 -20 0 -20Z" fill="#d6212d" stroke="#f4e8d6" strokeWidth="2" />
        <circle cy="-6" r="5" fill="#f4e8d6" />
      </g>
      <g transform="translate(440 36)" fill="#b9a495" fontFamily="Marcellus,serif" fontSize="12" textAnchor="middle">
        <path d="M0 -14L6 4L0 0L-6 4Z" fill="#e6b250" />
        <text y="20">N</text>
      </g>
    </svg>
  );
}
