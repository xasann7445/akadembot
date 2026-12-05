import { randomBytes } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { HttpError } from "../lib/errors.js";

/**
 * Fayllar FILES_DIR ichida (Railway da Volume). Bazada faqat nisbiy yoʻl
 * saqlanadi. Diskdagi nom tasodifiy: foydalanuvchi bergan nom yoʻlga kirmaydi.
 */
export function createStorage(root: string) {
  const resolve = (relative: string) => {
    const full = path.resolve(root, relative);
    if (!full.startsWith(path.resolve(root) + path.sep)) throw new HttpError(400, "invalid_input");
    return full;
  };

  return {
    resolve,
    async save(folder: string, extension: string, data: Buffer): Promise<string> {
      const relative = path.posix.join(folder, `${randomBytes(12).toString("hex")}.${extension}`);
      const full = resolve(relative);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, data);
      return relative;
    },
    read: (relative: string) => readFile(resolve(relative)),
    remove: (relative: string) => rm(resolve(relative), { recursive: true, force: true }),
  };
}

export type Storage = ReturnType<typeof createStorage>;

/** Yuklab olishda koʻrinadigan fayl nomi. */
export function safeName(title: string, extension: string): string {
  const base = title
    .replace(/[^\p{L}\p{N}ʻʼ ._-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70)
    .replace(/[. ]+$/, "");
  return `${base || "hujjat"}.${extension}`;
}
