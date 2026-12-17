"use client";

import { useEffect, useRef, useState } from "react";
import { Ban, Search, X } from "lucide-react";
import { BALANCE_CONFIRM_ABOVE, BALANCE_MAX, OWNER_BALANCE_LIMIT, type AdminUserDetailDto, type AdminUserDto } from "@akadembot/shared";
import { ActionError, List, Pager, ReasonModal, som, useAction, usePaged, when } from "@/components/admin/common";
import { UserLine, useDebounced } from "@/components/admin/user-line";
import { Modal } from "@/components/modal";
import { usePreferences } from "@/components/preferences";
import { LoadError, SkeletonList } from "@/components/ui";
import { api, requestKey } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

type Kind = "add" | "subtract" | "block";

const JOB_STATUS: Record<string, string> = { queued: "Navbatda", running: "Bajarilmoqda", done: "Tayyor", failed: "Xato", cancelled: "Bekor qilingan" };
const TOPUP_STATUS: Record<string, string> = { PENDING: "Kutilmoqda", APPROVED: "Tasdiqlangan", REJECTED: "Rad etilgan", EXPIRED: "Muddati oʻtgan", CANCELLED: "Bekor qilingan" };

function Section({ title, empty, children }: { title: string; empty: boolean; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1 font-semibold">{title}</h3>
      {empty ? <p className="text-sm text-muted">Hali yoʻq.</p> : <ul className="divide-y divide-line text-sm">{children}</ul>}
    </section>
  );
}

function Details({ detail }: { detail: AdminUserDetailDto }) {
  const { t } = usePreferences();
  return (
    <div className="space-y-6">
      <Section title="Soʻnggi ishlar" empty={!detail.recentJobs.length}>
        {detail.recentJobs.map((j) => (
          <li key={j.id} className="flex justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block break-words font-medium">{j.title}</span>
              <span className="text-muted">
                {when(j.createdAt)} · {JOB_STATUS[j.status] ?? j.status}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">{som(j.price)}</span>
          </li>
        ))}
      </Section>
      <Section title="Toʻlovlar" empty={!detail.topUps.length}>
        {detail.topUps.map((p) => (
          <li key={p.id} className="flex justify-between gap-3 py-2">
            <span className="text-muted">
              {when(p.createdAt)} · {TOPUP_STATUS[p.status] ?? p.status}
            </span>
            <span className="shrink-0 tabular-nums">{som(p.amount)}</span>
          </li>
        ))}
      </Section>
      <Section title="Balans tarixi" empty={!detail.ledger.length}>
        {detail.ledger.map((e) => (
          <li key={e.id} className="flex justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block font-medium">{e.type === "ADMIN" ? (e.amount > 0 ? t.topup.adminAdded : t.topup.adminDeducted) : t.topup.types[e.type]}</span>
              <span className="block break-words text-muted">
                {when(e.createdAt)} {e.title && `· ${e.title}`}
                {e.adminName && ` · admin: ${e.adminName}`}
              </span>
              {e.after && (
                <span className="block text-xs text-muted" data-testid="ledger-after">
                  {e.realDelta !== 0 ? "Asosiy" : "Bonus"}: {som((e.realDelta !== 0 ? e.after.real : e.after.bonus) - (e.realDelta || e.bonusDelta))} → {som(e.realDelta !== 0 ? e.after.real : e.after.bonus)}
                </span>
              )}
            </span>
            <span className="shrink-0 tabular-nums">{som(e.amount)}</span>
          </li>
        ))}
      </Section>
    </div>
  );
}

function Drawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => unknown }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current && !ref.current.open) ref.current.showModal();
  }, []);

  const { data: user, failed, reload } = useLoad<AdminUserDetailDto>(`/admin/users/${id}`);
  const { busy, error, run } = useAction(async () => {
    await Promise.all([reload(), onChanged()]);
  });
  const [kind, setKind] = useState<Kind | null>(null);
  const [balance, setBalance] = useState<"real" | "bonus">("real");
  const [amount, setAmount] = useState("");
  const [key, setKey] = useState("");
  // Ayirishdan oldin tasdiqlash oynasi: kim, qancha, qaysi balansdan
  const [confirm, setConfirm] = useState<string | null>(null);
  const [confirmKind, setConfirmKind] = useState<"add" | "subtract">("subtract");

  const value = Number(amount);
  const have = user ? (balance === "real" ? user.realBalance : user.bonusBalance) : 0;
  const action = kind ?? (confirm !== null ? confirmKind : null);
  const amountError =
    !Number.isInteger(value) || value <= 0
      ? "Summa musbat butun son boʻlsin."
      : value > OWNER_BALANCE_LIMIT
        ? `Bir martalik summa ${som(OWNER_BALANCE_LIMIT)} dan oshmasin.`
        : action === "add" && have + value > BALANCE_MAX
          ? `Jami balans ${som(BALANCE_MAX)} dan oshib ketadi.`
          : action === "subtract" && value > have
            ? `Ayiriladigan summa balansdan (${som(have)}) katta.`
            : null;

  const send = (action: Kind, reason: string) => {
    setKind(null);
    setConfirm(null);
    void run(() =>
      action === "block"
        ? api(`/admin/users/${id}/block`, { method: "POST", body: { blocked: !user!.blocked, reason } })
        : api(`/admin/users/${id}/balance`, { method: "POST", body: { balance, delta: (action === "subtract" ? -1 : 1) * value, reason, requestKey: key, ...(value > BALANCE_CONFIRM_ABOVE ? { confirmLarge: true } : {}) } }),
    );
  };
  const submit = (reason: string) => {
    if (kind === "block") return send("block", reason);
    if (!kind || amountError) return;
    if (kind === "subtract" || value > BALANCE_CONFIRM_ABOVE) {
      setConfirmKind(kind);
      setKind(null);
      return setConfirm(reason);
    }
    send(kind, reason);
  };
  const open = (next: Kind) => {
    setAmount("");
    setKey(requestKey());
    setKind(next);
  };

  return (
    <dialog
      ref={ref}
      aria-label="Foydalanuvchi maʼlumoti"
      data-testid="user-drawer"
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="admin-rise m-0 ml-auto h-dvh max-h-dvh w-[min(28rem,100vw)] border-l border-line bg-surface p-0 text-text backdrop:bg-black/40 sm:rounded-l-3xl"
    >
      <div className="p-5 pt-[calc(1.25rem+var(--tg-top,0px))]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Foydalanuvchi</h2>
          <button type="button" onClick={onClose} aria-label="Yopish" className="grid size-11 place-items-center rounded-xl hover:bg-surface-2">
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {failed ? (
          <LoadError onRetry={() => void reload()} />
        ) : !user ? (
          <SkeletonList rows={4} />
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-soft text-xl font-semibold text-brand-strong" aria-hidden="true">
                {user.name.trim().charAt(0).toUpperCase() || "?"}
              </span>
              <div className="min-w-0">
                <p className="break-words text-lg font-semibold">{user.name}</p>
                <p className="break-all text-sm text-muted">{user.accounts.join(" · ")}</p>
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {[
                ["Asosiy balans", som(user.realBalance)],
                ["Bonus balans", som(user.bonusBalance)],
                ["Telegram ID", user.telegramId ?? "—"],
                ["Username", user.username ? `@${user.username}` : "—"],
                ["Roʻyxatdan oʻtgan", when(user.createdAt)],
                ["Ishlar / takliflar", `${user.jobs} / ${user.invited}`],
                ["Birinchi ish bepul", user.freeUsed ? "ishlatilgan" : "ishlatilmagan"],
                ["Holati", user.blocked ? "Bloklangan" : "Faol"],
              ].map(([label, text]) => (
                <div key={label} className="rounded-2xl bg-surface-2 p-3">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="mt-0.5 break-words font-medium">{text}</dd>
                </div>
              ))}
            </dl>
            <ActionError code={error} />
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} data-testid="balance-add" onClick={() => open("add")} className="btn bg-brand text-on-brand">
                Balans qoʻshish
              </button>
              <button type="button" disabled={busy} data-testid="balance-subtract" onClick={() => open("subtract")} className="btn border border-line">
                Balansdan ayirish
              </button>
              <button type="button" disabled={busy} data-testid="user-block" onClick={() => open("block")} className="btn col-span-2 border border-line text-[var(--down)]">
                <Ban className="size-4" aria-hidden="true" />
                {user.blocked ? "Blokdan chiqarish" : "Bloklash"}
              </button>
            </div>
            <Details detail={user} />
          </div>
        )}
      </div>

      {user && (
        <>
          <ReasonModal title={kind && `${user.name}: ${kind === "add" ? "balans qoʻshish" : kind === "subtract" ? "balansdan ayirish" : user.blocked ? "blokdan chiqarish" : "bloklash"}`} onClose={() => setKind(null)} onSubmit={submit}>
            {kind && kind !== "block" && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <label className="text-sm font-medium">
                    Qaysi balans
                    <select className="field mt-1" value={balance} onChange={(e) => setBalance(e.target.value as "real" | "bonus")} data-testid="balance-kind">
                      <option value="real">Asosiy ({som(user.realBalance)})</option>
                      <option value="bonus">Bonus ({som(user.bonusBalance)})</option>
                    </select>
                  </label>
                  <label className="text-sm font-medium">
                    Summa (soʻm)
                    <input type="number" min={1} max={OWNER_BALANCE_LIMIT} className="field mt-1" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="balance-amount" />
                  </label>
                </div>
                {amount !== "" && amountError && (
                  <p role="alert" className="text-sm text-accent" data-testid="balance-error">
                    {amountError}
                  </p>
                )}
              </div>
            )}
          </ReasonModal>
          <Modal open={confirm !== null} title={confirmKind === "add" ? "Balans qoʻshishni tasdiqlang" : "Balansdan ayirishni tasdiqlang"} onClose={() => setConfirm(null)}>
            {confirm !== null && (
              <div className="space-y-3" data-testid="subtract-confirm">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  {value > BALANCE_CONFIRM_ABOVE && (
                    <p className="col-span-2 mb-1 font-semibold text-accent" data-testid="large-confirm-text">
                      Rostan ham {som(value)} {confirmKind === "add" ? "qoʻshilsinmi" : "ayirilsinmi"}?
                    </p>
                  )}
                  <dt className="text-muted">{confirmKind === "add" ? "Kimga" : "Kimdan"}</dt>
                  <dd className="font-semibold">{user.name}</dd>
                  <dt className="text-muted">Qancha</dt>
                  <dd className="font-semibold">{som(value)}</dd>
                  <dt className="text-muted">Qaysi balans</dt>
                  <dd className="font-semibold">
                    {balance === "real" ? "Asosiy" : "Bonus"} ({som(have)} → {som(confirmKind === "add" ? have + value : have - value)})
                  </dd>
                  <dt className="text-muted">Sabab</dt>
                  <dd className="break-words">{confirm}</dd>
                </dl>
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setConfirm(null)} className="btn border border-line">
                    Bekor qilish
                  </button>
                  <button type="button" onClick={() => send(confirmKind, confirm)} className="btn bg-accent text-white" data-testid="subtract-confirm-yes">
                    {confirmKind === "add" ? "Qoʻshish" : "Ayirish"}
                  </button>
                </div>
              </div>
            )}
          </Modal>
        </>
      )}
    </dialog>
  );
}

export default function Users() {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const users = usePaged<AdminUserDto>(`/admin/users?q=${encodeURIComponent(query)}`);
  const { setPage } = users;
  useEffect(() => setPage(0), [query, setPage]);
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <>
      <label className="relative mb-4 block">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input type="search" className="field !rounded-full !pl-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism, @username yoki Telegram ID" aria-label="Qidiruv" data-testid="user-search" />
      </label>
      <List items={users.data?.items} failed={users.failed} reload={users.reload} empty="Foydalanuvchi topilmadi.">
        {(user) => (
          <li key={user.id}>
            <button type="button" onClick={() => setSelected(user.id)} data-testid="user-row" className="card flex min-h-16 w-full items-center gap-3 p-3 text-left transition-colors hover:border-brand sm:px-4">
              <UserLine user={user} />
            </button>
          </li>
        )}
      </List>
      <Pager page={users.page} more={users.data?.more ?? false} setPage={users.setPage} />
      {selected && <Drawer key={selected} id={selected} onClose={() => setSelected(null)} onChanged={users.reload} />}
    </>
  );
}
