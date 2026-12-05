import path from "node:path";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { FileRef } from "@akadembot/shared";
import { requireAuth } from "../auth/session.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { extractSource } from "../files/extract.js";
import { createStorage } from "../files/storage.js";
import { singleFile, sniffType } from "../files/upload.js";
import { HttpError } from "../lib/errors.js";

const SOURCE_MAX = 20 * 1024 * 1024;

export function uploadRoutes(db: Db, env: Env) {
  const router = Router();
  const storage = createStorage(env.FILES_DIR);
  const limiter = rateLimit({
    windowMs: 10 * 60_000,
    limit: 30,
    keyGenerator: (req) => req.user!.id,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "rate_limited" },
  });

  router.post("/uploads/source", requireAuth, limiter, singleFile(SOURCE_MAX), async (req, res) => {
    const file = req.file;
    if (!file) throw new HttpError(400, "invalid_input");
    const type = sniffType(file.originalname, file.buffer);
    if (type !== "pdf" && type !== "docx" && type !== "txt") throw new HttpError(400, "file_type");

    const { text, warning } = await extractSource(type, file.buffer);
    const storagePath = await storage.save(path.posix.join("uploads", req.user!.id), type, file.buffer);
    const upload = await db.upload.create({
      data: {
        userId: req.user!.id,
        kind: "SOURCE",
        name: path.basename(file.originalname).slice(0, 200),
        path: storagePath,
        size: file.size,
        text,
        warning,
      },
    });
    res.status(201).json({ id: upload.id, name: upload.name, size: upload.size, warning: upload.warning } satisfies FileRef);
  });

  return router;
}
