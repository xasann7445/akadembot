/** AkademBot belgisi: yashil-sariq bitiruvchi shlapa. */
export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo.png" alt="" width={36} height={36} className="size-9 shrink-0 rounded-[10px]" aria-hidden="true" />
      {!compact && (
        <span className="text-lg font-bold tracking-tight">
          Akadem<span className="text-brand">Bot</span>
        </span>
      )}
    </span>
  );
}
