import { EventEmitter } from "node:events";

/**
 * Ishchi va SSE ulanishlari orasidagi xotira kanali. Qisman matn faqat shu
 * jarayonda yashaydi; holat esa har doim bazadan oʻqiladi.
 */
const partial = new Map<string, string>();
const events = new EventEmitter();
events.setMaxListeners(0);

export type HubEvent = { type: "delta"; text: string } | { type: "update" };

export const hub = {
  text: (jobId: string) => partial.get(jobId) ?? "",
  reset(jobId: string) {
    partial.set(jobId, "");
  },
  append(jobId: string, delta: string) {
    partial.set(jobId, (partial.get(jobId) ?? "") + delta);
    events.emit(jobId, { type: "delta", text: delta } satisfies HubEvent);
  },
  update(jobId: string) {
    events.emit(jobId, { type: "update" } satisfies HubEvent);
  },
  finish(jobId: string) {
    partial.delete(jobId);
    events.emit(jobId, { type: "update" } satisfies HubEvent);
  },
  subscribe(jobId: string, listener: (event: HubEvent) => void) {
    events.on(jobId, listener);
    return () => void events.off(jobId, listener);
  },
};
