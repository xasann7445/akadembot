/** Bosh sahifa uchun yengil SVG: tashqi rasm yoʻq (tez LCP, CLS yoʻq). */
export function HeroArt() {
  return (
    <svg viewBox="0 0 480 340" role="img" aria-label="Taqdimot slaydlari namunasi" className="h-auto w-full max-w-md" width="480" height="340">
      <rect x="40" y="30" width="300" height="190" rx="18" fill="var(--surface)" stroke="var(--line)" strokeWidth="2" />
      <rect x="64" y="58" width="150" height="16" rx="8" fill="var(--brand)" />
      <rect x="64" y="90" width="230" height="10" rx="5" fill="var(--line)" />
      <rect x="64" y="110" width="200" height="10" rx="5" fill="var(--line)" />
      <rect x="64" y="130" width="215" height="10" rx="5" fill="var(--line)" />
      <rect x="64" y="162" width="64" height="38" rx="10" fill="var(--brand-soft)" />
      <rect x="140" y="162" width="64" height="38" rx="10" fill="var(--brand-soft)" />
      <rect x="216" y="162" width="64" height="38" rx="10" fill="var(--accent-soft)" />
      <g>
        <rect x="190" y="130" width="250" height="160" rx="18" fill="var(--brand)" />
        <rect x="214" y="156" width="120" height="14" rx="7" fill="var(--on-brand)" opacity="0.95" />
        <rect x="214" y="184" width="190" height="9" rx="4.5" fill="var(--on-brand)" opacity="0.55" />
        <rect x="214" y="202" width="160" height="9" rx="4.5" fill="var(--on-brand)" opacity="0.55" />
        <circle cx="404" cy="254" r="16" fill="var(--accent)" />
        <path d="M397 254l5 5 9-10" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </svg>
  );
}
