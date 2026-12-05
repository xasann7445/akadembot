import JSZip from "jszip";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { HttpError } from "../lib/errors.js";
import type { FileType } from "./upload.js";

const MAX_CHARS = 100_000;
const MAX_UNZIPPED = 150 * 1024 * 1024;
const MAX_PAGES = 600;

export interface Extracted {
  text: string;
  warning: "scanned_pdf" | "empty_source" | null;
}

const clean = (text: string) =>
  text
    .replaceAll("\u0000", "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_CHARS);

/** Siqilgan "bomba" xotirani toʻldirmasligi uchun ochilgan hajm tekshiriladi. */
async function checkDocxSize(data: Buffer) {
  const zip = await JSZip.loadAsync(data);
  let total = 0;
  for (const file of Object.values(zip.files)) {
    total += (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0;
  }
  if (total > MAX_UNZIPPED) throw new HttpError(413, "file_too_large");
}

export async function extractSource(type: FileType, data: Buffer): Promise<Extracted> {
  try {
    let text = "";
    let pages = 1;
    if (type === "pdf") {
      const pdf = await getDocumentProxy(new Uint8Array(data));
      if (pdf.numPages > MAX_PAGES) throw new HttpError(413, "file_too_large");
      const result = await extractText(pdf, { mergePages: true });
      text = result.text;
      pages = result.totalPages;
    } else if (type === "docx") {
      await checkDocxSize(data);
      text = (await mammoth.extractRawText({ buffer: data })).value;
    } else {
      text = data.toString("utf8");
    }
    text = clean(text);
    // Rasmga olingan sahifalarda matn deyarli boʻlmaydi.
    if (type === "pdf" && text.length < pages * 50) return { text, warning: "scanned_pdf" };
    return { text, warning: text ? null : "empty_source" };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    // Buzilgan yoki parolli fayl
    throw new HttpError(400, "file_type");
  }
}
