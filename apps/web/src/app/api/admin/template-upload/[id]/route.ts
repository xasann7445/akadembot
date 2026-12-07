import type { NextRequest } from "next/server";

/** Shablon faylini almashtirish (PUT, .pptx, 60 MB gacha): tanani oqim sifatida API ga uzatadi. */
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const API = process.env.API_URL || "http://127.0.0.1:4000";
const MAX = 60 * 1024 * 1024 + 200_000;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[A-Za-z0-9]{1,40}$/.test(id)) return Response.json({ error: "not_found" }, { status: 404 });
  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX) return Response.json({ error: "file_too_large" }, { status: 413 });
  if (!req.body) return Response.json({ error: "invalid_input" }, { status: 400 });
  const headers: Record<string, string> = {};
  for (const name of ["content-type", "content-length", "cookie", "origin", "authorization", "x-forwarded-for"]) {
    const value = req.headers.get(name);
    if (value) headers[name] = value;
  }
  try {
    const res = await fetch(`${API}/api/admin/templates/${id}/file`, { method: "PUT", headers, body: req.body, duplex: "half" } as RequestInit);
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "application/json" } });
  } catch {
    return Response.json({ error: "server_error" }, { status: 502 });
  }
}
