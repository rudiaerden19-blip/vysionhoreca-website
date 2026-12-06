/**
 * Rijrichting → rechts: links rendieren (trekken), rechts slee.
 * viewBox-breedte: rendieren ~0–42%, slee ~42–100%.
 */
export function RetailChristmasSleighSvg() {
  return (
    <svg
      viewBox="0 0 500 100"
      className="block h-auto w-full"
      role="presentation"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="sleighRed" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ef4444" />
          <stop offset="100%" stopColor="#991b1b" />
        </linearGradient>
        <linearGradient id="runnerGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fde047" />
          <stop offset="100%" stopColor="#ca8a04" />
        </linearGradient>
      </defs>

      {/* —— Rendier 1 (voorste) —— */}
      <g transform="translate(2, 28)">
        <path
          d="M4 8 L12 0 M6 10 L0 2 M8 8 L-2 -2"
          stroke="#3f2a14"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="20" cy="20" r="11" fill="#9a6b45" />
        <ellipse cx="28" cy="22" rx="7" ry="5" fill="#7a5232" />
        <circle cx="16" cy="18" r="2" fill="#111" />
        <circle cx="30" cy="26" r="4" fill="#dc2626" />
        <ellipse cx="54" cy="28" rx="30" ry="15" fill="#a67c52" />
        <path d="M34 36 L34 50 M50 38 L50 52 M66 36 L66 50" stroke="#4a3018" strokeWidth="3.5" strokeLinecap="round" />
      </g>

      {/* —— Rendier 2 —— */}
      <g transform="translate(78, 24)">
        <path
          d="M4 10 L12 2 M6 12 L0 4 M8 10 L-2 0"
          stroke="#3f2a14"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="22" cy="22" r="12" fill="#8b5e3c" />
        <ellipse cx="30" cy="24" rx="7" ry="5" fill="#6b4423" />
        <circle cx="18" cy="20" r="2.2" fill="#111" />
        <circle cx="32" cy="28" r="4" fill="#dc2626" />
        <ellipse cx="58" cy="30" rx="32" ry="16" fill="#8b5e3c" />
        <path d="M36 38 L36 54 M52 40 L52 56 M70 38 L70 54" stroke="#3f2a14" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* Tuig naar slee */}
      <path d="M168 48 L210 44" stroke="#3f2a14" strokeWidth="3" strokeLinecap="round" />
      <path d="M168 52 L210 50" stroke="#3f2a14" strokeWidth="3" strokeLinecap="round" />
      <circle cx="210" cy="47" r="4" fill="#ca8a04" stroke="#854d0e" strokeWidth="1" />

      {/* —— Slee (achter rendieren) —— */}
      <g transform="translate(208, 0)">
        <path
          d="M28 52 C52 38 140 36 210 44 C238 48 252 62 244 76 C234 92 176 96 108 92 L48 86 C32 84 24 70 28 52 Z"
          fill="url(#sleighRed)"
          stroke="#7f1d1d"
          strokeWidth="1.5"
        />
        <path d="M44 56 C72 46 145 44 198 50" stroke="#fecaca" strokeWidth="3.5" fill="none" />
        <path d="M32 78 Q130 88 230 78" stroke="#fbbf24" strokeWidth="5" fill="none" strokeLinecap="round" />

        {/* Kerstman */}
        <ellipse cx="72" cy="48" rx="26" ry="22" fill="#dc2626" />
        <circle cx="72" cy="30" r="16" fill="#fecaca" />
        <path d="M56 30 Q72 50 88 30 Q72 44 56 30" fill="#fafafa" />
        <path d="M58 10 L72 2 L96 12 L72 16 Z" fill="#dc2626" />
        <circle cx="94" cy="12" r="6" fill="#fff" />
        <rect x="62" y="58" width="10" height="12" rx="1" fill="#1e293b" />
        <rect x="76" y="58" width="10" height="12" rx="1" fill="#1e293b" />
        <ellipse cx="108" cy="46" rx="12" ry="14" fill="#78350f" />

        <rect x="168" y="50" width="18" height="16" rx="2" fill="#16a34a" />
        <path d="M177 50 L177 66 M168 58 L186 58" stroke="#fef9c3" strokeWidth="2" />

        <path
          d="M18 92 Q120 100 248 88"
          stroke="url(#runnerGold)"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    </svg>
  )
}