const MAX_BYTES = 5 * 1024 * 1024;

/** Pexels dan bitta gorizontal rasm. Har qanday muammoda null: placeholder ishlatiladi. */
export async function pexelsImage(apiKey: string, query: string, pick: number, fetcher: typeof fetch = fetch): Promise<Buffer | null> {
  try {
    const url = `https://api.pexels.com/v1/search?${new URLSearchParams({ query: query.slice(0, 100), per_page: "5", orientation: "landscape" })}`;
    const res = await fetcher(url, { headers: { authorization: apiKey }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { photos?: { src?: { original?: string } }[] };
    const photos = data.photos ?? [];
    const original = photos[pick % Math.max(1, photos.length)]?.src?.original;
    if (!original?.startsWith("https://images.pexels.com/")) return null;
    // Maketdagi rasm qutisi nisbatida kesib olamiz (5.25 × 4.7).
    const image = await fetcher(`${original}?auto=compress&cs=tinysrgb&fit=crop&w=1050&h=940&fm=jpg`, { signal: AbortSignal.timeout(20_000) });
    if (!image.ok) return null;
    const buffer = Buffer.from(await image.arrayBuffer());
    const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
    return isJpeg && buffer.length <= MAX_BYTES ? buffer : null;
  } catch {
    return null;
  }
}
