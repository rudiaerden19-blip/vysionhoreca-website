const SLEIGH_BANNER_LINES = ['Vysion wenst u', 'prettige feestdagen'] as const

/** Kerstkaart-stijl slee + 2 rendieren + kerstman (zijaanzicht → rechts). */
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

      {/* Sneeuwvlokjes */}
      <circle cx="40" cy="18" r="2.5" fill="#fff" opacity="0.9" />
      <circle cx="200" cy="12" r="2" fill="#fff" opacity="0.75" />
      <circle cx="420" cy="20" r="2.5" fill="#fff" opacity="0.85" />

      {/* Rendier 1 */}
      <g transform="translate(8, 42)">
        <ellipse cx="34" cy="32" rx="26" ry="13" fill="#a67c52" />
        <ellipse cx="34" cy="32" rx="26" ry="13" fill="none" stroke="#6b4423" strokeWidth="1" opacity="0.35" />
        <path d="M52 30 Q68 22 76 26 L78 30 Q70 34 54 36 Z" fill="#a67c52" />
        <circle cx="74" cy="24" r="9" fill="#a67c52" />
        <ellipse cx="81" cy="26" rx="5" ry="4" fill="#8b5e3c" />
        <path
          d="M76 14 L82 4 M78 16 L88 8 M80 14 L90 2"
          stroke="#5c3d1e"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M22 40 L22 52 M34 42 L34 54 M46 40 L46 52" stroke="#5c3d1e" strokeWidth="3" strokeLinecap="round" />
        <circle cx="71" cy="22" r="1.8" fill="#1a1a1a" />
        <circle cx="67" cy="28" r="3" fill="#c41e3a" />
      </g>

      {/* Rendier 2 */}
      <g transform="translate(72, 38)">
        <ellipse cx="34" cy="34" rx="28" ry="14" fill="#8b5e3c" />
        <circle cx="76" cy="26" r="10" fill="#8b5e3c" />
        <ellipse cx="83" cy="28" rx="5.5" ry="4" fill="#6b4423" />
        <path
          d="M78 16 L86 6 M80 18 L92 10 M82 16 L94 4"
          stroke="#4a2f12"
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
        />
        <path d="M20 42 L20 56 M32 44 L32 58 M48 42 L48 56" stroke="#4a2f12" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="73" cy="24" r="2" fill="#1a1a1a" />
        <circle cx="69" cy="30" r="3.5" fill="#c41e3a" />
      </g>

      {/* Tuig */}
      <path
        d="M148 58 C170 52 195 48 215 50"
        stroke="#4a3728"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M148 62 C175 58 200 54 218 54"
        stroke="#4a3728"
        strokeWidth="2"
        fill="none"
      />

      {/* Slee-body */}
      <path
        d="M218 48 C240 38 310 36 360 42 C385 46 395 56 388 68 C380 78 340 82 280 80 L240 76 C228 74 218 64 218 48 Z"
        fill="url(#sleighRed)"
        stroke="#7f1d1d"
        strokeWidth="1.2"
      />
      <path
        d="M230 52 C255 44 305 42 350 48"
        stroke="#fecaca"
        strokeWidth="3"
        fill="none"
        opacity="0.85"
      />
      {/* Rand goud */}
      <path
        d="M222 70 Q280 78 370 72"
        stroke="#fbbf24"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
      />

      {/* Banners op slee */}
      <rect x="268" y="48" width="118" height="26" rx="4" fill="#7f1d1d" opacity="0.35" />
      <text x="278" y="58" fill="#fff8e7" fontSize="8" fontWeight="700" fontFamily="system-ui, sans-serif">
        {SLEIGH_BANNER_LINES.map((line, i) => (
          <tspan key={line} x="278" dy={i === 0 ? 0 : 10}>
            {line}
          </tspan>
        ))}
      </text>

      {/* Kerstman */}
      <g transform="translate(228, 28)">
        <ellipse cx="28" cy="38" rx="22" ry="18" fill="#c41e3a" />
        <path d="M10 38 Q28 52 46 38 L44 48 Q28 58 12 48 Z" fill="#f8fafc" />
        <circle cx="28" cy="22" r="14" fill="#fecaca" />
        <path d="M14 22 Q28 42 42 22 Q28 38 14 22" fill="#f8fafc" />
        <circle cx="22" cy="20" r="2" fill="#1e293b" />
        <circle cx="34" cy="20" r="2" fill="#1e293b" />
        <circle cx="28" cy="26" r="3" fill="#fca5a5" />
        <path d="M20 8 L28 2 L46 10 L28 14 Z" fill="#c41e3a" />
        <circle cx="44" cy="10" r="5" fill="#f8fafc" />
        <rect x="18" y="48" width="8" height="10" rx="1" fill="#1e293b" />
        <rect x="30" y="48" width="8" height="10" rx="1" fill="#1e293b" />
        <ellipse cx="50" cy="36" rx="10" ry="12" fill="#78350f" opacity="0.9" />
        <path d="M50 26 L54 20 L58 28 Z" fill="#92400e" />
      </g>

      {/* Glijders */}
      <path
        d="M210 88 Q320 96 430 84 Q450 82 460 86"
        stroke="url(#runnerGold)"
        strokeWidth="5"
        fill="none"
        strokeLinecap="round"
      />
      <path
        d="M205 92 Q315 100 435 88"
        stroke="#b45309"
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
        opacity="0.6"
      />

      {/* Cadeaus */}
      <rect x="340" y="52" width="14" height="12" rx="1" fill="#16a34a" stroke="#14532d" strokeWidth="0.8" />
      <path d="M347 52 L347 64 M340 58 L354 58" stroke="#fef08a" strokeWidth="1.5" />
      <rect x="358" y="54" width="12" height="10" rx="1" fill="#2563eb" />
      <path d="M364 54 L364 64 M358 59 L370 59" stroke="#fef08a" strokeWidth="1.2" />
    </svg>
  )
}