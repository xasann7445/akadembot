export function Avatar({ name, url, className = "size-10" }: { name: string; url: string | null; className?: string }) {
  if (url) {
    // Tashqi (Telegram/Google) rasm: next/image sozlamasiga bogʻlanmaymiz.
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={url} alt="" referrerPolicy="no-referrer" className={`${className} rounded-full object-cover`} />;
  }
  return (
    <span className={`${className} grid shrink-0 place-items-center rounded-full bg-brand font-bold text-on-brand`}>
      {name.trim().charAt(0).toUpperCase() || "A"}
    </span>
  );
}
