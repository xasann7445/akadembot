import { SAMPLE_DATA, bodyKindsOf } from "@akadembot/shared";
import { bodyCount, type DeckInput, type RawDeck } from "../../presentation/typed.js";

/** Kalitsiz (mock) rejim: registry namunalaridan taqdimot, turlar navbat bilan. */
export function mockTypedDeck(input: DeckInput): RawDeck {
  const n = bodyCount(input);
  const kinds = bodyKindsOf(input.limits);
  const body = Array.from({ length: n }, (_, i) => {
    const kind = kinds[i % kinds.length]!;
    return { type: kind, data: { ...SAMPLE_DATA[kind] }, notes: `${input.topic}: ${i + 1}-slayd izohi.` };
  });
  const items = (input.outline.length ? input.outline : body.map((s) => String(s.data.title ?? ""))).filter(Boolean).slice(0, 7);
  return {
    title: input.topic.slice(0, 80),
    slides: [
      { type: "title", data: { title: input.topic.slice(0, 80), subtitle: input.subject ?? "" } },
      ...(input.withAgenda ? [{ type: "plan", data: { title: "Reja", items: items.length >= 3 ? items : ["Kirish", "Asosiy qism", "Xulosa"] } }] : []),
      ...body,
      { type: "summary", data: SAMPLE_DATA.summary },
    ],
  };
}
