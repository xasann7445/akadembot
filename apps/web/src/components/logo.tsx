/** AkademBot belgisi: ochiq kitob ustidagi "A" va uchqun. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 40 40" className="size-9 shrink-0" aria-hidden="true">
        <rect width="40" height="40" rx="11" className="fill-brand" />
        <path
          d="M8 29c4-2.6 8-2.6 12 0 4-2.6 8-2.6 12 0M13 23 20 9l7 14"
          fill="none"
          className="stroke-on-brand"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="19" r="2.4" fill="#f5b454" />
      </svg>
      {!compact && (
        <span className="text-lg font-bold tracking-tight">
          Akadem<span className="text-brand">Bot</span>
        </span>
      )}
    </span>
  );
}
