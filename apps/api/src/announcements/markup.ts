/** Eʼlon matni oddiy belgilash bilan yoziladi: **qalin**, _kursiv_, [matn](https://havola). Telegram HTML ga xavfsiz oʻgiriladi. */

export const CAPTION_LIMIT = 1024;
export const TEXT_LIMIT = 4096;

const esc = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const LINK = /\[([^\]\n]{1,200})\]\((https?:\/\/[^\s)]{1,500})\)/g;

/** Havola, qalin, kursiv: eng avval havolalar chiqarib olinadi (ichidagi "_" buzilmasin). */
function convert(text: string, link: (label: string, url: string) => string, bold: (s: string) => string, italic: (s: string) => string, escape: (s: string) => string) {
  const links: string[] = [];
  const stash = text.replace(LINK, (_m, label: string, url: string) => {
    links.push(link(label, url));
    return `\uE000${links.length - 1}\uE000`;
  });
  const body = escape(stash)
    .replace(/\*\*(?=\S)([\s\S]+?)(?<=\S)\*\*/g, (_m, s: string) => bold(s))
    .replace(/(^|[\s(>])_(?=\S)([^_\n]+?)(?<=\S)_(?=$|[\s).,!?:;<])/g, (_m, pre: string, s: string) => `${pre}${italic(s)}`);
  return body.replace(/\uE000(\d+)\uE000/g, (_m, i: string) => links[Number(i)] ?? "");
}

export function toTelegramHtml(text: string): string {
  return convert(
    text,
    (label, url) => `<a href="${esc(url).replace(/"/g, "&quot;")}">${esc(label)}</a>`,
    (s) => `<b>${s}</b>`,
    (s) => `<i>${s}</i>`,
    esc,
  );
}

/** Ilova ichidagi bildirishnoma va uzunlik hisobi uchun: belgilarsiz matn. */
export function toPlain(text: string): string {
  return convert(text, (label) => label, (s) => s, (s) => s, (s) => s);
}

/** Xabarning Telegram HTML koʻrinishi va (belgilarsiz) uzunligi. */
export function compose(title: string, body: string) {
  return { html: `<b>${esc(title)}</b>\n\n${toTelegramHtml(body)}`, plain: `${title}\n\n${toPlain(body)}` };
}

export function isHttps(url: string) {
  try {
    return new URL(url).protocol === "https:";
  } catch {
    return false;
  }
}
