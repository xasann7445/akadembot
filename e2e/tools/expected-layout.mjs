// deck.json (job.result), slayd tartibi va rejim -> editordagi maket (renderDeckSlide) elementlari, .pptx bilan solishtirish uchun.
// rejim: full (hammasi) | notemplate (shablon element sozlamalarisiz) | nouser (foydalanuvchi override siz)
import { readFileSync } from "node:fs";
import { renderDeckSlide } from "../../packages/shared/dist/index.js";

const deck = JSON.parse(readFileSync(process.argv[2], "utf8"));
const mode = process.argv[4] ?? "full";
if (mode === "notemplate" && deck.themeData?.design) deck.themeData = { ...deck.themeData, design: { ...deck.themeData.design, elements: undefined } };
if (mode === "nouser") deck.overrides = undefined;
const layout = renderDeckSlide(deck, Number(process.argv[3]));
console.log(JSON.stringify(layout.elements.map((e) => ({ kind: e.kind, id: e.id ?? null, x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot ?? 0, color: e.color ?? e.fill ?? null, text: e.kind === "text" ? e.lines.join(" ") : null, runs: e.runs ?? null }))));
