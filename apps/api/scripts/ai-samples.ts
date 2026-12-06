/**
 * Tanlangan AI_PROVIDER bilan 4 ta namunaviy ish yaratadi: `npm run ai:samples`.
 * Haqiqiy generatorlar ishlatiladi, lekin baza, navbat va balansga tegilmaydi.
 */
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { findWizard, validateAnswers, type DeckData } from "@akadembot/shared";
import { createProvider, trackedAi } from "../src/ai/index.js";
import type { Db } from "../src/db.js";
import { countWords } from "../src/documents/words.js";
import { loadEnv } from "../src/env.js";
import { createStorage, safeName } from "../src/files/storage.js";
import { GENERATORS } from "../src/jobs/generators/index.js";

const SAMPLES = [
  {
    id: "1-insho-orol",
    service: "essay",
    target: "300 soʻz",
    answers: { type: "school", language: "uz", topic: "Orol dengizining qurishi", words: 300 },
  },
  { id: "2-insho-vatan", service: "essay", target: "500 soʻz", answers: { type: "school", language: "uz", topic: "Vatan", words: 500 } },
  {
    id: "3-taqdimot-quyosh",
    service: "presentation",
    target: "8 slayd",
    answers: { language: "uz", topic: "Quyosh energiyasidan foydalanish", slides: 8, chapters: 3, author: "Namuna Talaba" },
  },
  {
    id: "4-referat-suv",
    service: "referat",
    target: "5 bet",
    answers: {
      language: "uz",
      topic: "Oʻzbekistonda suv resurslari",
      pages: 5,
      subject: "Ekologiya",
      institution: "Namuna universiteti",
      author: "Namuna Talaba",
    },
  },
];

const env = loadEnv();
const provider = createProvider(env);
if (provider.id !== env.AI_PROVIDER) {
  console.error(`AI_PROVIDER=${env.AI_PROVIDER} uchun kalit yoʻq, namunalar yaratilmadi.`);
  process.exit(1);
}

const root = path.resolve(import.meta.dirname, "../../../samples");
const now = new Date();
const two = (n: number) => String(n).padStart(2, "0");
const date = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
let folder = path.join(root, `${provider.id}-${date}`);
// Oldingi natija ustiga yozilmaydi.
if (existsSync(folder)) folder += `-${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}`;
await mkdir(folder, { recursive: true });
const temp = await mkdtemp(path.join(tmpdir(), "akadembot-samples-"));

const rows: string[] = [];
const errors: string[] = [];

for (const sample of SAMPLES.filter((s) => !process.env.ONLY || s.id.startsWith(process.env.ONLY))) {
  const checked = validateAnswers(findWizard(sample.service)!, sample.answers);
  if (!checked.ok) throw new Error(`${sample.id}: ${JSON.stringify(checked.errors)}`);

  const usage: { inputTokens: number; outputTokens: number; costUsd: number }[] = [];
  // Sarf bazaga emas, xotiraga yoziladi.
  const none = { findUnique: async () => null };
  const memory = { apiUsage: { create: async ({ data }: { data: (typeof usage)[number] }) => usage.push(data) }, setting: none, template: none } as unknown as Db;
  const title = String(checked.answers.topic);
  const start = Date.now();
  let seconds = "";
  let words: number | string = "—";
  let status = "tayyor";

  console.log(`${sample.id}...`);
  try {
    const output = await GENERATORS[sample.service]!({
      db: memory,
      env,
      storage: createStorage(temp),
      job: { id: sample.id, userId: "samples", service: sample.service, title } as never,
      answers: checked.answers,
      folder: sample.id,
      ai: trackedAi(memory, provider, { userId: "samples", service: sample.service }),
      progress: async () => {},
      stream: () => {},
    });
    seconds = ((Date.now() - start) / 1000).toFixed(1);
    for (const file of output.files) await writeFile(path.join(folder, `${sample.id}-${safeName(title, file.kind.toLowerCase())}`), file.data);
    await writeFile(path.join(folder, `${sample.id}.json`), JSON.stringify(output.result, null, 2));
    if (sample.service === "presentation") {
      const deck = output.result as unknown as DeckData;
      const text = deck.slides.flatMap((s) => [s.title, s.subtitle ?? "", ...s.bullets, ...(s.stats ?? []).flatMap((x) => [x.value, x.label])]);
      words = `${countWords(text.join(" "))} (slayd matni, ${deck.slides.length} slayd)`;
    } else {
      words = output.words ?? "—";
    }
  } catch (error) {
    seconds = ((Date.now() - start) / 1000).toFixed(1);
    status = "XATO";
    errors.push(`- ${sample.id}: ${(error as Error).message}`);
    console.error(`${sample.id}:`, (error as Error).message);
  }

  const sum = (key: keyof (typeof usage)[number]) => usage.reduce((total, row) => total + Number(row[key]), 0);
  rows.push(
    `| ${sample.id} | ${sample.target} | ${status} | ${seconds} | ${usage.length} | ${sum("inputTokens")} | ${sum("outputTokens")} | ${sum("costUsd").toFixed(6)} | ${words} |`,
  );
}

await rm(temp, { recursive: true, force: true });
const summary = [
  `# AI namunalari: ${provider.id} (${provider.model}), ${date}`,
  "",
  "| Ish | Soʻralgan | Holat | Vaqt, s | Soʻrovlar | Kirish token | Chiqish token | Xarajat, $ | Soʻz soni |",
  "|---|---|---|---|---|---|---|---|---|",
  ...rows,
  ...(errors.length ? ["", "## Xatolar", "", ...errors] : []),
  "",
  "Vaqtga bepul tarif limiti (429) kutishlari ham kiradi. Soʻz soniga sarlavhalar va adabiyotlar kirmaydi.",
  "",
].join("\n");
await writeFile(path.join(folder, "summary.md"), summary);
console.log(`\n${summary}\nPapka: ${folder}`);
if (errors.length) process.exitCode = 1;
