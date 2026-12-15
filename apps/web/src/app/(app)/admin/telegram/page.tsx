"use client";

import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";
import { ActionError, useAction } from "@/components/admin/common";
import { LoadError, PageTitle, SkeletonList, Spinner } from "@/components/ui";

interface Status {
  configured: boolean;
  state: "none" | "connected" | "disconnected";
  phoneLast4: string | null;
  lastMessageAt: string | null;
  step: "code" | "password" | null;
}

const BASE = "/admin/telegram-account";

export default function TelegramAccountAdmin() {
  const { data, failed, reload } = useLoad<Status>(BASE);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const { busy, error, run } = useAction(reload);

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={2} />;

  // Kod va parol faqat shu sahifada kiritiladi (botga yozilsa Telegram kodni bekor qiladi). Holatda saqlanmaydi: yuborilgach tozalanadi.
  const send = (path: string, body: unknown, after: () => void) => (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await api(`${BASE}${path}`, { method: "POST", body });
      after();
    });
  };
  const cancel = () => void run(() => api(`${BASE}/login`, { method: "DELETE" }));
  const disconnect = () => {
    if (window.confirm("Telegram akkauntni uzasizmi? Avtomatik tasdiqlash toʻxtaydi.")) void run(() => api(BASE, { method: "DELETE" }));
  };

  return (
    <div className="max-w-3xl space-y-5">
      <PageTitle>Telegram akkaunt</PageTitle>

      <section className="card space-y-2 p-5" data-testid="tg-status">
        <h2 className="font-semibold">Holat</h2>
        {!data.configured && <p className="text-sm text-accent">Serverda TG_API_ID, TG_API_HASH va TG_SESSION_ENC_KEY sozlanmagan.</p>}
        <p>
          {data.state === "connected" && <span className="font-semibold text-brand-strong">✅ Ulangan</span>}
          {data.state === "disconnected" && <span className="font-semibold text-accent">⚠️ Uzilgan: qayta ulash kerak</span>}
          {data.state === "none" && <span className="font-semibold">Ulanmagan</span>}
          {data.phoneLast4 && <span className="text-muted"> · raqam oxiri ••{data.phoneLast4}</span>}
        </p>
        <p className="text-sm text-muted">Oxirgi xabar: {data.lastMessageAt ? new Date(data.lastMessageAt).toLocaleString() : "hali yoʻq"}</p>
        {data.state !== "none" && (
          <button type="button" onClick={disconnect} disabled={busy} className="btn border border-line bg-surface text-accent">
            Uzish
          </button>
        )}
      </section>

      {data.configured && data.state !== "connected" && (
        <section className="card space-y-3 p-5">
          <h2 className="font-semibold">Ulash</h2>
          {!data.step && (
            <form onSubmit={send("/login/phone", { phone }, () => {})} className="space-y-3">
              <input className="field" type="tel" inputMode="tel" autoComplete="off" placeholder="+998901234567" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} aria-label="Telefon raqam" />
              <button type="submit" disabled={busy || phone.replace(/\D/g, "").length < 9} className="btn bg-brand text-on-brand">
                {busy && <Spinner />}
                Kod yuborish
              </button>
            </form>
          )}
          {data.step === "code" && (
            <form onSubmit={send("/login/code", { code }, () => setCode(""))} className="space-y-3">
              <p className="text-sm text-muted">Telegramga kelgan kodni shu yerga kiriting (botga yozmang).</p>
              <input className="field" inputMode="numeric" autoComplete="off" placeholder="12345" value={code} maxLength={8} onChange={(e) => setCode(e.target.value)} aria-label="Telegram kodi" />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || code.trim().length < 4} className="btn bg-brand text-on-brand">
                  {busy && <Spinner />}
                  Tasdiqlash
                </button>
                <button type="button" onClick={cancel} disabled={busy} className="btn border border-line bg-surface">
                  Bekor qilish
                </button>
              </div>
            </form>
          )}
          {data.step === "password" && (
            <form onSubmit={send("/login/password", { password }, () => setPassword(""))} className="space-y-3">
              <p className="text-sm text-muted">Akkauntda 2 bosqichli parol yoqilgan. Parol saqlanmaydi.</p>
              <input className="field" type="password" autoComplete="off" value={password} maxLength={256} onChange={(e) => setPassword(e.target.value)} aria-label="2 bosqichli parol" />
              <div className="flex gap-2">
                <button type="submit" disabled={busy || !password} className="btn bg-brand text-on-brand">
                  {busy && <Spinner />}
                  Kirish
                </button>
                <button type="button" onClick={cancel} disabled={busy} className="btn border border-line bg-surface">
                  Bekor qilish
                </button>
              </div>
            </form>
          )}
          <ActionError code={error} />
          <p className="text-sm text-muted">
            Karta egasining Telegram akkauntini ulang: tizim faqat @CardXabarBot chatidagi kirim xabarlarini oʻqiydi. Hech narsa yubormaydi va oʻchirmaydi. Sessiya bazada shifrlangan holda saqlanadi.
          </p>
        </section>
      )}
    </div>
  );
}
