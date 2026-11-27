'use client';

interface IconProps {
  className?: string;
}

export function IconTemp({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path d="M26 12a6 6 0 0 1 12 0v22.5a11 11 0 1 1-12 0V12Z" stroke="#0f3b5f" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="32" cy="44" r="6.5" fill="#f04a24" />
      <rect x="29.5" y="18" width="5" height="24" rx="2.5" fill="#f04a24" />
      <path d="M44 18h7M44 26h5M44 34h7" stroke="#0f3b5f" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconO2({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <text x="10" y="42" fill="#0f3b5f" fontSize="28" fontWeight="800" fontFamily="sans-serif">O</text>
      <text x="33" y="48" fill="#0f3b5f" fontSize="18" fontWeight="800" fontFamily="sans-serif">2</text>
      <circle cx="48" cy="14" r="4.5" stroke="#00b4ff" strokeWidth="3" />
      <circle cx="53" cy="27" r="3" stroke="#00b4ff" strokeWidth="2.5" />
      <circle cx="13" cy="51" r="3" stroke="#00b4ff" strokeWidth="2.5" />
      <circle cx="24" cy="55" r="2.5" stroke="#00b4ff" strokeWidth="2.5" />
    </svg>
  );
}

export function IconPh({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <path d="M10 36a22 22 0 0 1 7-16" stroke="#f04a24" strokeWidth="6" strokeLinecap="butt" />
      <path d="M17 20a22 22 0 0 1 15-6" stroke="#f59e0b" strokeWidth="6" strokeLinecap="butt" />
      <path d="M32 14a22 22 0 0 1 15 6" stroke="#22c55e" strokeWidth="6" strokeLinecap="butt" />
      <path d="M47 20a22 22 0 0 1 7 16" stroke="#0ea5e9" strokeWidth="6" strokeLinecap="butt" />
      <circle cx="32" cy="36" r="3.5" stroke="#0f3b5f" strokeWidth="3" fill="#fff" />
      <path d="M34 33.5 42 23" stroke="#0f3b5f" strokeWidth="3" strokeLinecap="round" />
      <text x="19" y="55" fill="#0f3b5f" fontSize="19" fontWeight="800" fontFamily="sans-serif">pH</text>
    </svg>
  );
}

export function IconCE({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="11" y="25" width="42" height="27" rx="5" stroke="#00b4ff" strokeWidth="3.5" />
      <path d="M19 15v17M45 15v17" stroke="#0f3b5f" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M34 7l-7 10h6l-3 9 9-11h-6l1-8Z" fill="#facc15" />
      <path d="M15 44c4-3 8 3 12 0s8 3 12 0 8 3 10 0" stroke="#00b4ff" strokeWidth="3" strokeLinecap="round" />
      <text x="20" y="40" fill="#0f3b5f" fontSize="14" fontWeight="800" fontFamily="sans-serif">CE</text>
    </svg>
  );
}

export function IconSal({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="35" y="9" width="14" height="19" rx="4" transform="rotate(35 35 9)" fill="#0f3b5f" stroke="#00b4ff" strokeWidth="2.5" />
      <circle cx="28" cy="27" r="1.5" fill="#00b4ff" />
      <circle cx="33" cy="30" r="1.5" fill="#00b4ff" />
      <text x="16" y="45" fill="#0f3b5f" fontSize="16" fontWeight="800" fontFamily="sans-serif">SAL</text>
      <path d="M10 51c5-4 9 4 14 0s9 4 14 0 9 4 16 0" stroke="#00b4ff" strokeWidth="3" strokeLinecap="round" />
      <path d="M10 57c5-4 9 4 14 0s9 4 14 0 9 4 16 0" stroke="#00b4ff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function IconTDS({ className = 'w-7 h-7' }: IconProps) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect x="28" y="8" width="8" height="8" rx="2" fill="#00b4ff" />
      <rect x="17" y="16" width="7" height="7" rx="2" fill="#00b4ff" />
      <rect x="39" y="17" width="7" height="7" rx="2" fill="#00b4ff" />
      <rect x="28" y="22" width="7" height="7" rx="2" fill="#00b4ff" />
      <rect x="11" y="27" width="5" height="5" rx="1.5" fill="#00b4ff" />
      <text x="14" y="48" fill="#0f3b5f" fontSize="17" fontWeight="800" fontFamily="sans-serif">TDS</text>
      <path d="M10 55c5-4 9 4 14 0s9 4 14 0 9 4 16 0" stroke="#00b4ff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
