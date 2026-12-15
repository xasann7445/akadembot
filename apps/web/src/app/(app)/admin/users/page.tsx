"use client";

import { useState } from "react";
import type { AdminUserDetailDto, AdminUserDto } from "@akadembot/shared";
import { ActionError, List, Pager, ReasonModal, som, useAction, usePaged, when } from "@/components/admin/common";
import { Modal } from "@/components/modal";
import { usePreferences } from "@/components/preferences";
import { PageTitle, SkeletonList } from "@/components/ui";
import { api, requestKey } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

type Pending = { user: AdminUserDto; kind: "add" | "subtract" | "block" };

function History({ id }: { id: string }) {
  const { t } = usePreferences();
  const { data } = useLoad<AdminUserDetailDto>(`/admin/users/${id}`);
  if (!data) return <SkeletonList rows={3} />;
  return (
    <ul className="max-h-96 divide-y divide-line overflow-y-auto text-sm">
      {data.ledger.map((e) => (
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
    </ul>
  );
}

export default function Users() {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const users = usePaged<AdminUserDto>(`/admin/users?q=${encodeURIComponent(query)}`);
  const { busy, error, run } = useAction(users.reload);
  const [pending, setPending] = useState<Pending | null>(null);
  const [history, setHistory] = useState<AdminUserDto | null>(null);
  const [balance, setBalance] = useState<"real" | "bonus">("real");
  const [amount, setAmount] = useState("");
  const [key, setKey] = useState("");
  // Ayirishdan oldin tasdiqlash oynasi: kim, qancha, qaysi balansdan
  const [confirm, setConfirm] = useState<{ pending: Pending; reason: string } | null>(null);

  const value = Number(amount);
  const sign = pending?.kind === "subtract" ? -1 : 1;
  const active = pending ?? confirm?.pending ?? null;
  const have = active ? (balance === "real" ? active.user.realBalance : active.user.bonusBalance) : 0;
  const amountError = !Number.isInteger(value) || value <= 0 ? "Summa musbat butun son boʻlsin." : sign < 0 && value > have ? `Ayiriladigan summa balansdan (${som(have)}) katta.` : null;

  const send = (target: Pending, reason: string) => {
    setPending(null);
    setConfirm(null);
    const { user, kind } = target;
    void run(() =>
      kind === "block"
        ? api(`/admin/users/${user.id}/block`, { method: "POST", body: { blocked: !user.blocked, reason } })
        : api(`/admin/users/${user.id}/balance`, { method: "POST", body: { balance, delta: (kind === "subtract" ? -1 : 1) * value, reason, requestKey: key } }),
    );
  };
  const submit = (reason: string) => {
    const target = pending!;
    if (target.kind === "block") return send(target, reason);
    if (amountError) return;
    // Ayirish: avval tasdiqlash oynasi
    if (target.kind === "subtract") {
      setPending(null);
      setConfirm({ pending: target, reason });
      return;
    }
    send(target, reason);
  };

  return (
    <>
      <PageTitle>Foydalanuvchilar</PageTitle>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          users.setPage(0);
          setQuery(q.trim());
        }}
        className="mb-4 flex gap-2"
      >
        <input type="search" className="field min-w-0 flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism, username, email yoki ID" aria-label="Qidiruv" />
        <button type="submit" className="btn border border-line">
          Qidirish
        </button>
      </form>
      <ActionError code={error} />
      <List items={users.data?.items} failed={users.failed} reload={users.reload} empty="Foydalanuvchi topilmadi.">
        {(user) => (
          <li key={user.id} className="card p-4" data-testid="user-row">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="break-words font-semibold">
                  {user.name} {user.blocked && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">Bloklangan</span>}
                </p>
                <p className="break-all text-sm text-muted">{user.accounts.join(" · ")}</p>
                <p className="text-sm text-muted">
                  {when(user.createdAt)} · {user.jobs} ta ish · {user.invited} ta taklif
                </p>
                <p className="text-sm text-muted" data-testid="free-status">
                  Birinchi ish bepul: {user.freeUsed ? "ishlatilgan" : "ishlatilmagan"}
                </p>
              </div>
              <p className="text-sm tabular-nums">
                Asosiy: <strong>{som(user.realBalance)}</strong>
                <br />
                Bonus: <strong>{som(user.bonusBalance)}</strong>
              </p>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {(["add", "subtract"] as const).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  disabled={busy}
                  data-testid={`balance-${kind}`}
                  onClick={() => {
                    setAmount("");
                    setKey(requestKey());
                    setPending({ user, kind });
                  }}
                  className="btn border border-line"
                >
                  {kind === "add" ? "Balans qoʻshish" : "Balansdan ayirish"}
                </button>
              ))}
              <button type="button" onClick={() => setHistory(user)} className="btn border border-line">
                Tarix
              </button>
              <button type="button" disabled={busy} onClick={() => setPending({ user, kind: "block" })} className="btn border border-line text-accent">
                {user.blocked ? "Blokdan chiqarish" : "Bloklash"}
              </button>
            </div>
          </li>
        )}
      </List>
      <Pager page={users.page} more={users.data?.more ?? false} setPage={users.setPage} />

      <ReasonModal
        title={pending && `${pending.user.name}: ${pending.kind === "add" ? "balans qoʻshish" : pending.kind === "subtract" ? "balansdan ayirish" : pending.user.blocked ? "blokdan chiqarish" : "bloklash"}`}
        onClose={() => setPending(null)}
        onSubmit={submit}
      >
        {pending && pending.kind !== "block" && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm font-medium">
                Qaysi balans
                <select className="field mt-1" value={balance} onChange={(e) => setBalance(e.target.value as "real" | "bonus")} data-testid="balance-kind">
                  <option value="real">Asosiy ({som(pending.user.realBalance)})</option>
                  <option value="bonus">Bonus ({som(pending.user.bonusBalance)})</option>
                </select>
              </label>
              <label className="text-sm font-medium">
                Summa (soʻm)
                <input type="number" min={1} className="field mt-1" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="balance-amount" />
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
      <Modal open={confirm !== null} title="Balansdan ayirishni tasdiqlang" onClose={() => setConfirm(null)}>
        {confirm && (
          <div className="space-y-3" data-testid="subtract-confirm">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-muted">Kimdan</dt>
              <dd className="font-semibold">{confirm.pending.user.name}</dd>
              <dt className="text-muted">Qancha</dt>
              <dd className="font-semibold">{som(value)}</dd>
              <dt className="text-muted">Qaysi balansdan</dt>
              <dd className="font-semibold">{balance === "real" ? "Asosiy" : "Bonus"} ({som(have)} → {som(have - value)})</dd>
              <dt className="text-muted">Sabab</dt>
              <dd className="break-words">{confirm.reason}</dd>
            </dl>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirm(null)} className="btn border border-line">
                Bekor qilish
              </button>
              <button type="button" onClick={() => send(confirm.pending, confirm.reason)} className="btn bg-accent text-white" data-testid="subtract-confirm-yes">
                Ayirish
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={history !== null} title={history?.name ?? ""} onClose={() => setHistory(null)}>
        {history && <History id={history.id} />}
      </Modal>
    </>
  );
}
