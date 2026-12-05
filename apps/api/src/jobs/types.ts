import type { FileKind, Job, Prisma } from "@prisma/client";
import type { Answers } from "@akadembot/shared";
import type { TrackedAi } from "../ai/index.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import type { Storage } from "../files/storage.js";

export interface GenerationContext {
  db: Db;
  env: Env;
  storage: Storage;
  ai: TrackedAi;
  job: Job;
  answers: Answers;
  /** Foydalanuvchining ismi (muallif koʻrsatilmagan joylar uchun) */
  userName: string;
  /** Shu ish uchun fayllar papkasi (FILES_DIR ichida) */
  folder: string;
  progress(percent: number): Promise<void>;
  /** Sahifada jonli koʻrinadigan matn boʻlagi */
  stream(delta: string): void;
}

export interface GeneratedOutput {
  result: Prisma.InputJsonValue;
  /** Yakuniy soʻz soni (matnli hujjatlarda) */
  words?: number;
  files: { kind: FileKind; name: string; data: Buffer }[];
}

export type Generator = (context: GenerationContext) => Promise<GeneratedOutput>;
