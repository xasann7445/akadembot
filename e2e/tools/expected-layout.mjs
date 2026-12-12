// deck.json (job.result) va slayd tartibi -> editordagi maket (renderDeckSlide) elementlari, .pptx bilan solishtirish uchun.
import { readFileSync } from "node:fs";
import { renderDeckSlide } from "../../packages/shared/dist/index.js";

const deck = JSON.parse(readFileSync(process.argv[2], "utf8"));
const layout = renderDeckSlide(deck, Number(process.argv[3]));
console.log(JSON.stringify(layout.elements.map((e) => ({ kind: e.kind, id: e.id ?? null, x: e.x, y: e.y, w: e.w, h: e.h, rot: e.rot ?? 0, color: e.color ?? e.fill ?? null, text: e.kind === "text" ? e.lines.join(" ") : null, runs: e.runs ?? null }))));
