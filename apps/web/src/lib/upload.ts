import { authHeaders } from "./telegram";

/** Fayl yuklash (XHR: progress uchun). Server javobi JSON; xatoda Error(code). */
export function sendFile<T = unknown>(url: string, method: "POST" | "PUT", form: FormData, onProgress: (percent: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [k, v] of Object.entries(authHeaders())) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => {
      let data: unknown = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        // javob JSON emas
      }
      if (xhr.status >= 200 && xhr.status < 300) return resolve(data as T);
      reject(new Error((data as { error?: string } | null)?.error ?? "server_error"));
    };
    xhr.onerror = () => reject(new Error("server_error"));
    xhr.send(form);
  });
}

/** Serverdan fayl olib, brauzerda saqlash oynasini ochadi (POST, Bearer yoki cookie bilan). */
export async function downloadFile(url: string, fallbackName: string): Promise<void> {
  const res = await fetch(url, { method: "POST", headers: { ...authHeaders(), "content-type": "application/json" }, body: "{}" });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error ?? "server_error");
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get("content-disposition") ?? "")?.[1] ?? fallbackName;
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}
