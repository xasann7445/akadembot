import type { Job } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  FALLBACK_THEME,
  MIN_FONT,
  PREMIUM_THEMES,
  SAMPLE_DRAFTS,
  SLIDE_FIELDS,
  SLIDE_TYPES,
  defaultPlaceholders,
  draftToSlide,
  fitsBox,
  fixDraft,
  layoutSlide,
  truncateWords,
  validateDraft,
  type SlideDraft,
  type SlideType,
} from "@akadembot/shared";
import { AiError, type JsonRequest, type TrackedAi } from "../src/ai/index.js";
import { presentationGenerator } from "../src/jobs/generators/presentation.js";
import { assertDeckClean, emptyRaw, settleSlide, settleTitle, type PipelineContext, type RawSlide } from "../src/presentation/deck.js";
import { db, resetDb, testEnv } from "./helpers.js";

beforeEach(resetDb);
afterAll(() => db.$disconnect());

const themes = [FALLBACK_THEME, ...PREMIUM_THEMES.filter((t) => ["algebra", "chemistry", "geography", "white"].includes(t.id))];

describe("slayd turlari: limitlar", () => {
  it("har bir shablonda 7 tur uchun limit hisoblanadi, namunalar sigʻadi, minimal shrift 14", () => {
    for (const theme of themes) {
      const all = defaultPlaceholders(theme);
      for (const type of SLIDE_TYPES) {
        expect(Object.keys(all[type]).sort(), `${theme.id}/${type}`).toEqual(SLIDE_FIELDS[type].map((f) => f.name).sort());
        for (const limit of Object.values(all[type])) {
          expect(limit.maxChars).toBeGreaterThan(5);
          expect(limit.maxLines).toBeGreaterThan(0);
          expect(limit.minFontSize).toBeGreaterThanOrEqual(MIN_FONT);
          expect(limit.width).toBeGreaterThan(0);
        }
        expect(validateDraft(SAMPLE_DRAFTS[type], all[type]), `${theme.id}/${type}`).toEqual([]);
      }
    }
  });

  // Har bir tur uchun matnni ataylab buzamiz: tuzatilgach limitga mos va maketda qutiga sigʻishi shart.
  const flood = (type: SlideType): SlideDraft => {
    const long = "Juda uzun jumla ".repeat(60);
    const many = Array.from({ length: 15 }, (_, i) => `${i} ${long}`);
    return { type, title: long, subtitle: long, bullets: many, left: many, right: many, heads: [long, long, long, long, long], rows: Array.from({ length: 9 }, () => [long, long, long, long, long]), quote: long, author: long };
  };

  it.each(SLIDE_TYPES)("%s: toshib ketgan matn qisqartiriladi va maketga sigʻadi (barcha shablonlarda)", (type) => {
    for (const theme of themes) {
      const ph = defaultPlaceholders(theme)[type];
      const broken = flood(type);
      expect(validateDraft(broken, ph).length, `${theme.id}/${type}`).toBeGreaterThan(0);
      const fixed = fixDraft(broken, ph);
      expect(validateDraft(fixed, ph), `${theme.id}/${type}`).toEqual([]);
      const slide = draftToSlide(fixed);
      const layout = layoutSlide(slide, theme, 3);
      for (const el of layout.elements) {
        if (el.kind !== "text" || el.lines.join("") === "“" || /^\d+$/.test(el.lines.join(""))) continue;
        expect(el.size, `${theme.id}/${type}: shrift`).toBeGreaterThanOrEqual(MIN_FONT);
        expect(fitsBox(el.lines, el.w, el.h, el.size, el.bullet), `${theme.id}/${type}: "${el.lines[0]?.slice(0, 30)}" sigʻmadi`).toBe(true);
      }
    }
  });

  it("qisqartirish soʻz chegarasida: yarim soʻz qolmaydi", () => {
    const text = "Bu juda uzun gap boʻlib uni soʻz chegarasida qisqartirish kerak boʻladi";
    const cut = truncateWords(text, 30);
    expect(cut.length).toBeLessThanOrEqual(30);
    expect(text.startsWith(cut)).toBe(true);
    expect(text.charAt(cut.length)).toBe(" ");
  });

  it("boʻsh majburiy maydon, {{...}}, kirill, notoʻgʻri jadval aniqlanadi", () => {
    const ph = defaultPlaceholders(FALLBACK_THEME);
    expect(validateDraft({ type: "content", title: "", bullets: [] }, ph.content).map((i) => i.code)).toEqual(expect.arrayContaining(["empty"]));
    expect(validateDraft({ type: "content", title: "{{title}}", bullets: ["a", "b", "c"] }, ph.content).map((i) => i.code)).toContain("leftover");
    expect(validateDraft({ type: "content", title: "Salom", bullets: ["Привет", "b", "c"] }, ph.content, { latin: true }).map((i) => i.code)).toContain("cyrillic");
    expect(validateDraft({ type: "content", title: "Салом", bullets: ["a", "b", "c"] }, ph.content, { latin: false })).toEqual([]);
    const table: SlideDraft = { type: "table", title: "T", heads: ["A", "B", "C"], rows: [["1", "2"], ["3", "4", "5"]] };
    expect(validateDraft(table, ph.table).map((i) => i.code)).toContain("columns");
    // {{...}} qoldigʻi tuzatishda oʻchadi
    expect(fixDraft({ type: "content", title: "Mavzu {{title}}", bullets: ["a {{x}} b", "c", "d"] }, ph.content).title).toBe("Mavzu");
  });
});

// ---------- AI javobini tekshirish va qayta soʻrash ----------

const placeholders = defaultPlaceholders(FALLBACK_THEME);
const baseCtx = (ai: Pick<TrackedAi, "json">, extra: Partial<PipelineContext> = {}): PipelineContext => ({
  ai,
  language: "uz",
  latin: true,
  types: new Set(SLIDE_TYPES),
  placeholders,
  spell: (s) => s,
  conclusionLabel: "Xulosa",
  ...extra,
});

/** Skriptlangan AI: har bir chaqiruvga navbatdagi javob (yoki xato). */
function scripted(replies: (unknown | Error)[]) {
  const calls: { purpose: string; prompt: string }[] = [];
  const ai = {
    async json<T>(purpose: string, request: JsonRequest<T>): Promise<T> {
      calls.push({ purpose, prompt: request.prompt });
      const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
      if (reply instanceof Error) throw reply;
      return request.schema.parse(reply);
    },
  } as Pick<TrackedAi, "json">;
  return { ai, calls };
}

const raw = (extra: Partial<RawSlide>): RawSlide => ({ ...emptyRaw(), ...extra });
const good = raw({ type: "content", title: "Yaxshi sarlavha", bullets: ["Birinchi band", "Ikkinchi band", "Uchinchi band"], notes: "Izoh." });
const topic = "Suv resurslari";

describe("slaydni tekshirish va qayta soʻrash", () => {
  it("toʻgʻri slayd: AI ga qayta murojaat yoʻq", async () => {
    const { ai, calls } = scripted([]);
    const draft = await settleSlide(good, baseCtx(ai), { topic });
    expect(calls).toHaveLength(0);
    expect(draft.type).toBe("content");
  });

  it("toshib ketgan matn: faqat shu slayd qayta soʻraladi, tuzatilgan javob olinadi", async () => {
    const long = raw({ ...good, bullets: [`${"uzun matn ".repeat(60)}`, "b", "c"] });
    const { ai, calls } = scripted([good]);
    const draft = await settleSlide(long, baseCtx(ai), { topic });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.purpose).toBe("presentation.slide");
    expect(calls[0]!.prompt).toMatch(/characters, the maximum is/);
    expect(draft.bullets).toEqual(good.bullets);
  });

  it("AI tuzatmasa: eng koʻpi 2 marta soʻraladi, keyin matn qisqartiriladi", async () => {
    const long = raw({ ...good, title: "Sarlavha " + "x".repeat(0) + "juda uzun ".repeat(40), bullets: [`${"uzun matn ".repeat(60)}`, "b", "c", "d", "e", "f", "g", "h"] });
    const { ai, calls } = scripted([long]);
    const draft = await settleSlide(long, baseCtx(ai), { topic });
    expect(calls).toHaveLength(2);
    expect(validateDraft(draft, placeholders.content, { latin: true })).toEqual([]);
    expect(draft.bullets!.length).toBeLessThanOrEqual(placeholders.content.bullets!.maxItems);
  });

  it("notoʻgʻri slayd turi: qayta soʻraladi; hal boʻlmasa oddiy slaydga aylanadi", async () => {
    const weird = raw({ ...good, type: "pie_chart" });
    const fixed = scripted([good]);
    expect((await settleSlide(weird, baseCtx(fixed.ai), { topic })).type).toBe("content");
    expect(fixed.calls).toHaveLength(1);
    expect(fixed.calls[0]!.prompt).toMatch(/is not allowed/);

    const stubborn = scripted([new AiError("Anthropic JSON sxemadan oʻtmadi")]);
    const draft = await settleSlide(weird, baseCtx(stubborn.ai), { topic });
    expect(stubborn.calls).toHaveLength(2);
    expect(draft.type).toBe("content");
    expect(validateDraft(draft, placeholders.content)).toEqual([]);
  });

  it("shablon qoʻllamaydigan tur (jadval yoʻq) ruxsat etilmaydi", async () => {
    const table = raw({ type: "table", title: "Jadval", heads: ["A", "B"], rows: [["1", "2"], ["3", "4"]], bullets: ["x", "y", "z"] });
    const { ai, calls } = scripted([good]);
    const draft = await settleSlide(table, baseCtx(ai, { types: new Set<SlideType>(["title", "content", "conclusion", "thanks"]) }), { topic });
    expect(calls).toHaveLength(1);
    expect(draft.type).toBe("content");
  });

  it("boʻsh majburiy maydon: qayta soʻraladi; AI xato bersa (buzilgan JSON) ham slayd boʻsh qolmaydi", async () => {
    const empty = raw({ type: "content", title: "Faqat sarlavha", bullets: [], notes: "Bu slayd haqida batafsil izoh beriladi. Ikkinchi gap ham bor." });
    const { ai, calls } = scripted([new AiError("Anthropic JSON sxemadan oʻtmadi")]);
    const draft = await settleSlide(empty, baseCtx(ai), { topic });
    expect(calls).toHaveLength(2);
    expect(draft.bullets!.length).toBeGreaterThan(0);
    // Oxirgi chorada bandlar soni kam boʻlishi mumkin, lekin boʻsh maydon yoki toshgan matn boʻlmaydi.
    expect(validateDraft(draft, placeholders.content).filter((i) => i.code !== "too_few")).toEqual([]);
  });

  it("tuzatib boʻlmaydigan boʻsh slayd: xato (nuqsonli fayl berilmaydi)", async () => {
    const nothing = raw({ type: "content", title: "", bullets: [], notes: "" });
    const { ai } = scripted([nothing]);
    await expect(settleSlide(nothing, baseCtx(ai), { topic: "" })).rejects.toThrow(/slide_invalid/);
  });

  it("lotin tilida kirill harflari: qayta soʻraladi, hal boʻlmasa kirill soʻzlar olib tashlanadi", async () => {
    const mixed = raw({ ...good, title: "Mavzu Привет", bullets: ["Birinchi", "Ikkinchi мир", "Uchinchi"] });
    const ok = scripted([good]);
    expect((await settleSlide(mixed, baseCtx(ok.ai), { topic })).title).toBe("Yaxshi sarlavha");
    expect(ok.calls[0]!.prompt).toMatch(/Cyrillic/);
    const stubborn = scripted([mixed]);
    const draft = await settleSlide(mixed, baseCtx(stubborn.ai), { topic });
    expect(JSON.stringify(draft)).not.toMatch(/[Ѐ-ӿ]/);
    // Kirill tilida esa qabul qilinadi
    const cyr = raw({ ...good, title: "Сарлавҳа", bullets: ["Биринчи", "Иккинчи", "Учинчи"] });
    const none = scripted([]);
    await settleSlide(cyr, baseCtx(none.ai, { latin: false }), { topic });
    expect(none.calls).toHaveLength(0);
  });

  it("{{...}} qoldigʻi: qayta soʻraladi va hech qachon natijada qolmaydi", async () => {
    const left = raw({ ...good, title: "{{title}}", bullets: ["{{bullets}}", "b", "c"] });
    const { ai } = scripted([left]);
    const draft = await settleSlide(left, baseCtx(ai), { topic });
    expect(JSON.stringify(draft)).not.toMatch(/\{\{|\}\}/);
  });

  it("oxirgi slayd xulosa boʻladi (doimiy sarlavha bilan), oraliqdagi xulosa oddiy slayd", async () => {
    const { ai } = scripted([]);
    const last = await settleSlide(raw({ ...good, type: "conclusion", title: "Boshqa sarlavha" }), baseCtx(ai), { topic, last: true });
    expect([last.type, last.title]).toEqual(["conclusion", "Xulosa"]);
    const middle = await settleSlide(raw({ ...good, type: "conclusion" }), baseCtx(ai), { topic });
    expect(middle.type).toBe("content");
    const forced = await settleSlide(good, baseCtx(ai), { topic, last: true });
    expect(forced.type).toBe("conclusion");
  });

  it("titul: uzun sarlavha qayta soʻraladi; foydalanuvchi yozgan fan nomi (kirill) AI ga qaytarilmaydi", async () => {
    const long = "Juda uzun mavzu nomi ".repeat(12);
    const { ai, calls } = scripted([raw({ type: "title", title: "Qisqa mavzu", quote: "Taglavha" })]);
    const slide = await settleTitle({ title: long, subtitle: "x", meta: ["Tayyorladi: A"] }, baseCtx(ai), topic);
    expect(calls).toHaveLength(1);
    expect(slide.title).toBe("Qisqa mavzu");
    const user = scripted([]);
    const t2 = await settleTitle({ title: "Mavzu", subtitle: "Физика", subtitleFromUser: true, meta: [] }, baseCtx(user.ai), topic);
    expect(user.calls).toHaveLength(0);
    expect(t2.subtitle).toBe("Физика");
  });
});

// ---------- butun generator ----------

const genContext = (ai: Pick<TrackedAi, "json">, extra: Record<string, unknown> = {}) => ({
  db,
  env: testEnv(),
  storage: undefined as never,
  ai: ai as TrackedAi,
  job: { title: "Sinov" } as Job,
  answers: { language: "uz", topic, subject: "Ekologiya", teacher: "N. Rahimova", planMode: "none", tier: "standard", density: "short", slides: 8, chapters: 4, template: "random", ...extra },
  folder: "x",
  progress: async () => {},
  stream: () => {},
});

const deckOf = (count: number, slide: Partial<RawSlide> = {}) => ({
  title: "Suv resurslarini tejash",
  subtitle: "Taqdimot",
  agendaTitle: "Reja",
  agenda: ["Kirish", "Asosiy qism"],
  thanks: "Rahmat!",
  slides: Array.from({ length: count }, (_, i) => raw({ ...good, title: `Slayd ${i + 1}`, ...slide })),
});

describe("taqdimot generatori: AI xatolari", () => {
  it("javob token limitida uzilsa (max_tokens) qayta soʻraladi, kamroq slayd bilan", async () => {
    const asked: number[] = [];
    const ai = {
      async json<T>(purpose: string, request: JsonRequest<T>): Promise<T> {
        const need = Number(/Return exactly (\d+) items/.exec(request.prompt)?.[1]);
        asked.push(need);
        if (asked.length === 1) throw new AiError("Javob token limitida uzildi", undefined, "max_tokens");
        return request.schema.parse(deckOf(need));
      },
    } as Pick<TrackedAi, "json">;
    const out = await presentationGenerator(genContext(ai));
    const deck = out.result as unknown as { slides: { layout: string }[] };
    expect(asked[0]).toBe(6);
    expect(asked[1]).toBe(3);
    expect(deck.slides).toHaveLength(8);
    expect(deck.slides.at(-2)!.layout).toBe("conclusion");
  });

  it("buzilgan javob, toshgan matn va notoʻgʻri turlar bilan ham toza prezentatsiya chiqadi", async () => {
    const long = "uzun ".repeat(120);
    const slides = [
      raw({ ...good, bullets: [long, "b", "c"] }),
      raw({ ...good, type: "unknown_thing" }),
      raw({ ...good, title: "", bullets: [] }),
      raw({ ...good, title: "{{title}}", bullets: ["{{bullets}}", "x", "y"] }),
      raw({ ...good, bullets: ["Salom мир", "b", "c"] }),
      raw({ type: "table", title: "Jadval", heads: ["A", "B"], rows: [["1", "2"], ["3"]], bullets: [], left: [], right: [], quote: "", author: "", notes: "Izoh." }),
    ];
    const ai = {
      async json<T>(purpose: string, request: JsonRequest<T>): Promise<T> {
        if (purpose === "presentation.deck") return request.schema.parse({ ...deckOf(6), slides });
        // Qayta soʻrovlarda ham yomon javob: tizim oʻzi tuzatishi kerak.
        return request.schema.parse(slides[0]);
      },
    } as Pick<TrackedAi, "json">;
    const out = await presentationGenerator(genContext(ai));
    const deck = out.result as unknown as { slides: { layout: string; title: string; bullets: string[] }[] };
    expect(deck.slides).toHaveLength(8);
    const text = JSON.stringify(deck);
    expect(text).not.toMatch(/\{\{|\}\}/);
    expect(text).not.toMatch(/[Ѐ-ӿ]/);
    expect(text).not.toMatch(/imageQuery|"image"/);
    for (const s of deck.slides) expect(s.title.length).toBeGreaterThan(0);
    assertDeckClean(deck.slides as never, { placeholders, latin: true });
  });
});
