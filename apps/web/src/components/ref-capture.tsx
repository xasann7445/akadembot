"use client";

import { useEffect } from "react";

/** ?ref=ID ni roʻyxatdan oʻtishgacha 30 kun cookie da saqlaydi (birinchi havola ustun). */
export function RefCapture() {
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (!ref || !/^[a-z0-9]{10,40}$/i.test(ref) || document.cookie.includes("ab_ref=")) return;
    const secure = window.location.protocol === "https:" ? "; secure" : "";
    document.cookie = `ab_ref=${ref}; path=/; max-age=2592000; samesite=lax${secure}`;
  }, []);
  return null;
}
