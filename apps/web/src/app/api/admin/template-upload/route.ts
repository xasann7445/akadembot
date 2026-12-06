import type { NextRequest } from "next/server";

/**
 * Shablon yuklash (.pptx, 60 MB gacha). Boshqa /api yoʻllari uchun proksi chegarasi (25 MB) oʻzgarmagan:
 * bu yoʻl tanani oqim sifatida API ga uzatadi. Ruxsatni (admin) va hajmni API tekshiradi.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const API = process.env.API_URL || "http://127.0.0.1:4000";
const MAX = 60 * 1024 * 1024 + 200_000;

export async function POST(req: NextRequest) {
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX) return Response.json({ error: "file_too_large" }, { status: 413 });
  if (!req.body) return Response.json({ error: "invalid_input" }, { status: 400 });
  const headers: Record<string, string> = {};
  for (const name of ["content-type", "content-length", "cookie", "origin", "authorization", "x-forwarded-for"]) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  try {
    const res = await fetch(`${API}/api/admin/templates`, { method: "POST", headers, body: req.body, duplex: "half" } as RequestInit);
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json" } });
  } catch {
    return Response.json({ error: "server_error" }, { status: 502 });
  }
}
