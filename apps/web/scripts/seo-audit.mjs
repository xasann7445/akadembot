// Ochiq sahifalar SEO auditi: node scripts/seo-audit.mjs http://localhost:3100
// Tekshiradi: title ≤60, description ≤155, bitta H1, ≥600 soʻz (tavsiya etilgan sahifalarda), canonical, lang, OG/Twitter, JSON-LD, alt, ichki havolalar.
const base = (process.argv[2] ?? "http://localhost:3100").replace(/\/$/, "");
const strip = (h) => h.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/g, " ");
const words = (h) => (strip(h).match(/[\p{L}\p{N}ʻʼ'’-]+/gu) ?? []).length;
const get = (h, re) => h.match(re)?.[1];

const sm = await (await fetch(`${base}/sitemap.xml`)).text();
const urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
console.log(`sitemap: ${urls.length} URL`);
let bad = 0;
const seenTitles = new Map();
for (const u of urls) {
  const path = new URL(u).pathname;
  const res = await fetch(base + path);
  const html = await res.text();
  const main = get(html, /<main[\s\S]*?>([\s\S]*?)<\/main>/) ?? html;
  const title = get(html, /<title>([^<]*)<\/title>/) ?? "";
  const desc = get(html, /<meta name="description" content="([^"]*)"/) ?? "";
  const h1 = (main.match(/<h1[\s>]/g) ?? []).length;
  const h2 = (main.match(/<h2[\s>]/g) ?? []).length;
  const wc = words(main);
  const canon = get(html, /<link rel="canonical" href="([^"]*)"/);
  const lang = get(html, /<html[^>]*lang="([^"]*)"/);
  const og = /property="og:image"/.test(html) && /name="twitter:card"/.test(html);
  const ld = [...html.matchAll(/application\/ld\+json/g)].length;
  const imgNoAlt = (html.match(/<img(?![^>]*\balt=)[^>]*>/g) ?? []).length;
  const noindex = /name="robots" content="[^"]*noindex/.test(html);
  const links = new Set([...main.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]));
  const problems = [];
  if (res.status !== 200) problems.push(`status ${res.status}`);
  if (!title || title.length > 60) problems.push(`title ${title.length}`);
  if (!desc || desc.length > 155) problems.push(`description ${desc.length}`);
  if (h1 !== 1) problems.push(`h1=${h1}`);
  if (wc < 600) problems.push(`soʻz=${wc}`);
  if (!canon) problems.push("canonical yoʻq");
  if (lang !== "uz") problems.push(`lang=${lang}`);
  if (!og) problems.push("og/twitter yoʻq");
  if (!ld) problems.push("json-ld yoʻq");
  if (imgNoAlt) problems.push(`alt yoʻq: ${imgNoAlt}`);
  if (noindex) problems.push("NOINDEX");
  if (links.size < 3) problems.push(`ichki havola=${links.size}`);
  if (seenTitles.has(title)) problems.push(`title takror: ${seenTitles.get(title)}`);
  seenTitles.set(title, path);
  if (problems.length) bad++;
  console.log(`${problems.length ? "✗" : "✓"} ${path.padEnd(48)} title=${title.length} desc=${desc.length} h1=${h1} h2=${h2} soʻz=${wc} ld=${ld} links=${links.size} ${problems.join(", ")}`);
}
// Ichki havolalar buzilmaganmi
const all = new Set();
for (const u of urls) {
  const html = await (await fetch(u.replace(/^https?:\/\/[^/]+/, base))).text();
  for (const m of html.matchAll(/href="(\/[^"#?]*)"/g)) all.add(m[1]);
}
for (const p of all) {
  if (/^\/(_next|api)\b|\.(png|ico|svg|webmanifest|xml|txt)$/.test(p)) continue;
  const r = await fetch(base + p, { redirect: "manual" });
  if (r.status >= 400) { bad++; console.log(`✗ buzilgan havola: ${p} → ${r.status}`); }
}
console.log(bad ? `\n${bad} muammo` : "\nHammasi joyida");
process.exit(bad ? 1 : 0);
