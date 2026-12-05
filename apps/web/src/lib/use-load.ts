"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "./api";

/** GET soʻrovi: maʼlumot, xato holati va qayta yuklash. */
export function useLoad<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!path) return;
    setFailed(false);
    try {
      setData(await api<T>(path));
    } catch {
      setFailed(true);
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { data, failed, reload, setData };
}
