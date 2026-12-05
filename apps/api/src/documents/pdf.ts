import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);

/** LibreOffice bor-yoʻqligi: SOFFICE_PATH, PATH yoki Windows dagi standart joy. */
export function findSoffice(explicit?: string): string | null {
  if (explicit) return existsSync(explicit) ? explicit : null;
  const names = process.platform === "win32" ? ["soffice.exe"] : ["soffice", "libreoffice"];
  const folders = (process.env.PATH ?? "").split(path.delimiter).filter(Boolean);
  if (process.platform === "win32") folders.push("C:\\Program Files\\LibreOffice\\program");
  for (const folder of folders) {
    for (const name of names) {
      const full = path.join(folder, name);
      if (existsSync(full)) return full;
    }
  }
  return null;
}

// Bir vaqtda bitta konvertatsiya: LibreOffice xotirani koʻp oladi.
let queue: Promise<unknown> = Promise.resolve();

export function toPdf(soffice: string, inputPath: string): Promise<Buffer> {
  const task = queue.then(async () => {
    const work = await mkdtemp(path.join(tmpdir(), "akadem-pdf-"));
    try {
      const profile = pathToFileURL(path.join(work, "profile")).href;
      await run(soffice, [`-env:UserInstallation=${profile}`, "--headless", "--convert-to", "pdf", "--outdir", work, inputPath], {
        timeout: 120_000,
      });
      return await readFile(path.join(work, `${path.parse(inputPath).name}.pdf`));
    } finally {
      await rm(work, { recursive: true, force: true }).catch(() => {});
    }
  });
  queue = task.catch(() => {});
  return task;
}
