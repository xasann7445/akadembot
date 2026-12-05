import type { NextFunction, Request, RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "../lib/errors.js";

/**
 * Juda katta soʻrovning tanasi saqlanmasdan oʻqib tashlanadi, keyin 413.
 * Oʻqimay javob berilsa, web proksisi 500 qaytaradi. Proksi tanani kesgan boʻlsa
 * oxiri kelmaydi, shuning uchun kutish vaqti cheklangan.
 */
function rejectTooLarge(req: Request, next: NextFunction) {
  let sent = false;
  const reply = () => {
    if (sent) return;
    sent = true;
    clearTimeout(timer);
    next(new HttpError(413, "file_too_large"));
  };
  const timer = setTimeout(reply, 5000);
  req.on("end", reply);
  req.on("close", reply);
  req.resume();
}

/** Bitta faylni xotiraga qabul qiladi; hajm chegarasidan oshsa 413. */
export function singleFile(maxBytes: number): RequestHandler {
  const receive = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 5, fieldSize: 10_000 },
    defParamCharset: "utf8",
  }).single("file");

  return (req, res, next) => {
    if (Number(req.headers["content-length"] ?? 0) > maxBytes + 100_000) return rejectTooLarge(req, next);
    receive(req, res, (error: unknown) => {
      if (!error) return next();
      const tooLarge = error instanceof multer.MulterError && error.code === "LIMIT_FILE_SIZE";
      next(tooLarge ? new HttpError(413, "file_too_large") : new HttpError(400, "invalid_input"));
    });
  };
}

export type FileType = "pdf" | "docx" | "txt" | "png" | "jpg" | "webp";

/** Kengaytmaga emas, fayl boshidagi baytlarga ham qaraladi. */
export function sniffType(name: string, data: Buffer): FileType | null {
  const extension = name.toLowerCase().split(".").pop();
  const starts = (...bytes: number[]) => bytes.every((b, i) => data[i] === b);
  switch (extension) {
    case "pdf":
      return data.subarray(0, 5).toString("latin1") === "%PDF-" ? "pdf" : null;
    case "docx":
      return starts(0x50, 0x4b, 0x03, 0x04) ? "docx" : null;
    case "txt":
      return data.includes(0) ? null : "txt";
    case "png":
      return starts(0x89, 0x50, 0x4e, 0x47) ? "png" : null;
    case "jpg":
    case "jpeg":
      return starts(0xff, 0xd8, 0xff) ? "jpg" : null;
    case "webp":
      return data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP" ? "webp" : null;
    default:
      return null;
  }
}
