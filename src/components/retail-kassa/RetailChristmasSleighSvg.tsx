/** Zijaanzicht: rendieren vooraan (kop links), slee achteraan — rijrichting naar rechts. */
export function RetailChristmasSleighSvg() {
  return (
    <svg
      viewBox="0 0 520 120"
      className="h-auto w-full"
      role="presentation"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="sleighRed" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#e63946" />
          <stop offset="100%" stopColor="#9d0208" />
        </linearGradient>
        <linearGradient id="runnerGold" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#fcd34d" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>

      <circle cx="480" cy="16" r="2.5" fill="#fff" opacity="0.85" />
      <circle cx="300" cy="10" r="2" fill="#fff" opacity="0.7" />

      {/* Rendier 1 — kop links */}
      <g transform="translate(4, 40)">
        <path
          d="M6 10 L14 2 M8 12 L2 4 M10 10 L0 0"
          stroke="#4a2f12"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="22" cy="22" r="10" fill="#8b5e3c" />
        <ellipse cx="30" cy="24" rx="6" ry="4.5" fill="#6b4423" />
        <circle cx="18" cy="20" r="2" fill="#1a1a1a" />
        <circle cx="32" cy="28" r="3.5" fill="#c41e3a" />
        <ellipse cx="58" cy="30" rx="28" ry="14" fill="#a67c52" />
        <path d="M38 38 L38 52 M52 40 L52 54 M68 38 L68 52" stroke="#5c3d1e" strokeWidth="3" strokeLinecap="round" />
      </g>

      {/* Rendier 2 */}
      <g transform="translate(88, 36)">
        <path
          d="M6 12 L14 4 M8 14 L2 6 M10 12 L0 2"
          stroke="#4a2f12"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="24" cy="24" r="11" fill="#8b5e3c" />
        <ellipse cx="32" cy="26" rx="6" ry="5" fill="#6b4423" />
        <circle cx="20" cy="22" r="2.2" fill="#1a1a1a" />
        <circle cx="34" cy="30" r="3.5" fill="#c41e3a" />
        <ellipse cx="62" cy="32" rx="30" ry="15" fill="#8b5e3c" />
        <path d="M42 40 L42 56 M56 42 L56 58 M72 40 L72 56" stroke="#4a2f12" strokeWidth="3.5" strokeLinecap="round" />
      </g>

      <path
        d="M178 56 C198 50 215 48 232 50"
        stroke="#4a3728"
        strokeWidth="2.5"
        fill="none"
      />
      <path
        d="M178 60 C200 56 218 54 235 56"
        stroke="#4a3728"
        strokeWidth="2.5"
        fill="none"
      />

      {/* Slee + kerstman */}
      <path
        d="M238 46 C262 34 340 32 395 40 C420 44 432 56 424 70 C414 84 368 88 302 86 L258 82 C244 80 236 68 238 46 Z"
        fill="url(#sleighRed)"
        stroke="#7f1d1d"
        strokeWidth="1.2"
      />
      <path
        d="M252 50 C280 40 335 38 378 44"
        stroke="#fecaca"
        strokeWidth="3"
        fill="none"
        opacity="0.9"
      />
      <path
        d="M242 74 Q310 82 400 74"
        stroke="#fbbf24"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />

      <g transform="translate(252, 24)">
        <ellipse cx="32" cy="40" rx="24" ry="19" fill="#c41e3a" />
        <path d="M12 40 Q32 56 52 40 L50 50 Q32 60 14 50 Z" fill="#f8fafc" />
        <circle cx="32" cy="24" r="15" fill="#fecaca" />
        <path d="M16 24 Q32 44 48 24 Q32 40 16 24" fill="#f8fafc" />
        <circle cx="26" cy="22" r="2" fill="#1e293b" />
        <circle cx="38" cy="22" r="2" fill="#1e293b" />
        <path d="M22 6 L32 0 L50 8 L32 12 Z" fill="#c41e3a" />
        <circle cx="48" cy="8" r="5" fill="#f8fafc" />
        <rect x="22" y="50" width="9" height="11" rx="1" fill="#1e293b" />
        <rect x="34" y="50" width="9" height="11" rx="1" fill="#1e293b" />
        <ellipse cx="54" cy="38" rx="11" ry="13" fill="#78350f" />
      </g>

      <rect x="368" y="48" width="16" height="14" rx="1" fill="#16a34a" stroke="#14532d" strokeWidth="0.8" />
      <path d="M376 48 L376 62 M368 55 L384 55" stroke="#fef08a" strokeWidth="1.5" />
      <rect x="388" y="50" width="14" height="12" rx="1" fill="#2563eb" />
      <path d="M395 50 L395 62 M388 56 L402 56" stroke="#fef08a" strokeWidth="1.2" />

      <path
        d="M228 86 Q340 94 455 82 Q470 80 478 84"
        stroke="url(#runnerGold)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  )
}