const MAX_BYTES = 5 * 1024 * 1024;

const isPixabayHost = (url: string) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && (u.hostname === "pixabay.com" || u.hostname.endsWith(".pixabay.com"));
  } catch {
    return false;
  }
};

/**
 * Pixabay dan bitta gorizontal foto. Pixabay hotlink qilishni taqiqlaydi, shuning uchun
 * rasm yuklab olinadi va chaqiruvchi uni oʻz faylida saqlaydi. Muammoda null: placeholder.
 */
export async function pixabayImage(apiKey: string, query: string, pick: number, fetcher: typeof fetch = fetch): Promise<Buffer | null> {
  try {
    const params = new URLSearchParams({
      key: apiKey,
      q: query.slice(0, 100),
      image_type: "photo",
      orientation: "horizontal",
      safesearch: "true",
      per_page: "5",
    });
    const res = await fetcher(`https://pixabay.com/api/?${params}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { hits?: { largeImageURL?: string; webformatURL?: string }[] };
    const hits = data.hits ?? [];
    const hit = hits[pick % Math.max(1, hits.length)];
    for (const url of [hit?.largeImageURL, hit?.webformatURL]) {
      if (!url || !isPixabayHost(url)) continue;
      const image = await fetcher(url, { signal: AbortSignal.timeout(20_000) });
      if (!image.ok) continue;
      const buffer = Buffer.from(await image.arrayBuffer());
      const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8;
      if (isJpeg && buffer.length <= MAX_BYTES) return buffer;
    }
    return null;
  } catch {
    return null;
  }
}
