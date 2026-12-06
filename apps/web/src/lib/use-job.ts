"use client";

import { useCallback, useEffect, useState } from "react";
import type { JobDetailDto, JobDto } from "@akadembot/shared";
import { api, ApiError } from "./api";
import { getBearer } from "./telegram";

const finished = (job: JobDto) => job.status === "done" || job.status === "failed";

/** Ishni yuklaydi va tugagunicha SSE orqali kuzatadi. */
export function useJob(id: string, onFinished: () => void) {
  const [job, setJob] = useState<JobDetailDto | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<"not_found" | "load" | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const loaded = await api<JobDetailDto>(`/jobs/${id}`);
      setJob(loaded);
      return loaded;
    } catch (e) {
      setError(e instanceof ApiError && e.status === 404 ? "not_found" : "load");
      return null;
    }
  }, [id]);

  useEffect(() => {
    let source: EventSource | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const watch = async () => {
      const first = await load();
      if (!first || cancelled || finished(first)) return;
      // Mini App: sessiya Bearer token bilan, EventSource sarlavha yubora olmaydi. Holat har 2 soniyada soʻraladi.
      if (getBearer()) {
        timer = setInterval(() => {
          void api<JobDetailDto>(`/jobs/${id}`).then((next) => {
            if (cancelled) return;
            setJob(next);
            if (finished(next)) {
              if (timer) clearInterval(timer);
              onFinished();
            }
          }, () => {});
        }, 2000);
        return;
      }
      source = new EventSource(`/api/jobs/${id}/events`);
      const apply = (next: JobDto) => {
        setJob((current) => (current ? { ...current, ...next } : current));
        if (finished(next)) {
          source?.close();
          void load();
          onFinished();
        }
      };
      source.addEventListener("snapshot", (e) => {
        const data = JSON.parse((e as MessageEvent).data) as { job: JobDto; text: string };
        setText(data.text);
        apply(data.job);
      });
      source.addEventListener("delta", (e) => {
        const data = JSON.parse((e as MessageEvent).data) as { text: string };
        setText((current) => current + data.text);
      });
      source.addEventListener("status", (e) => apply(JSON.parse((e as MessageEvent).data) as JobDto));
      // Uzilsa EventSource oʻzi qayta ulanadi va yangi snapshot oladi.
    };

    void watch();
    return () => {
      cancelled = true;
      source?.close();
      if (timer) clearInterval(timer);
    };
  }, [id, load, onFinished]);

  return { job, text, error, reload: load };
}
