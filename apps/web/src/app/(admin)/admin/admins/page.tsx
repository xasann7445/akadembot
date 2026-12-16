"use client";

import { useState } from "react";
import { Crown, Pencil, Plus, Search, Trash2 } from "lucide-react";
import type { AdminMemberDto, AdminUserDto, Paged } from "@akadembot/shared";
import { ActionError, useAction, when } from "@/components/admin/common";
import { UserLine, useDebounced } from "@/components/admin/user-line";
import { Modal } from "@/components/modal";
import { LoadError, SkeletonList } from "@/components/ui";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/use-load";

const PERMISSIONS = [
  ["templates", "Shablonlarni boshqarish"],
  ["payments", "Toʻlovlarni koʻrish va tasdiqlash"],
  ["stats", "Statistikani koʻrish"],
  ["announcements", "Eʼlonlar yuborish"],
] as const;

function Checks({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  return (
    <fieldset className="space-y-1">
      <legend className="mb-1 text-sm font-medium">Ruxsatlar</legend>
      {PERMISSIONS.map(([key, label]) => (
        <label key={key} className="flex min-h-11 items-center gap-3 rounded-xl px-2 hover:bg-surface-2">
          <input type="checkbox" className="size-5 accent-[var(--brand)]" data-testid={`perm-${key}`} checked={value.includes(key)} onChange={(e) => onChange(e.target.checked ? [...value, key] : value.filter((p) => p !== key))} />
          <span className="text-sm">{label}</span>
        </label>
      ))}
      <p className="pt-1 text-xs text-muted">Kichik admin foydalanuvchilar balansi va bloki, adminlar hamda sozlamalarga tegina olmaydi.</p>
    </fieldset>
  );
}

function AddModal({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (notified: boolean) => unknown }) {
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);
  const found = useLoad<Paged<AdminUserDto>>(open && query ? `/admin/users?q=${encodeURIComponent(query)}` : null);
  const [user, setUser] = useState<AdminUserDto | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const { busy, error, run } = useAction(() => undefined);
  const close = () => {
    setQ("");
    setUser(null);
    setPermissions([]);
    onClose();
  };
  const save = async () => {
    let notified = false;
    const ok = await run(async () => {
      notified = (await api<{ notified: boolean }>("/admin/admins", { method: "POST", body: { userId: user!.id, permissions } })).notified;
    });
    if (!ok) return;
    close();
    await onAdded(notified);
  };

  return (
    <Modal open={open} title="Admin qoʻshish" onClose={close}>
      {user ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
            <UserLine user={user} />
          </div>
          <div>
            <p className="mb-2 text-sm">
              <span className="text-muted">Rol:</span> <strong>Kichik admin</strong>
            </p>
            <Checks value={permissions} onChange={setPermissions} />
          </div>
          <ActionError code={error} />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setUser(null)} className="btn border border-line">
              Orqaga
            </button>
            <button type="button" disabled={busy} onClick={() => void save()} className="btn bg-brand text-on-brand" data-testid="admin-save">
              Saqlash
            </button>
          </div>
        </div>
      ) : (
        <div>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" className="field !rounded-full !pl-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism, @username yoki Telegram ID" aria-label="Foydalanuvchi qidirish" data-testid="admin-search" autoFocus />
          </label>
          {query && found.data && (
            <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
              {found.data.items.map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => setUser(u)} data-testid="admin-candidate" className="flex min-h-14 w-full items-center gap-3 rounded-2xl p-2 text-left hover:bg-surface-2">
                    <UserLine user={u} />
                  </button>
                </li>
              ))}
              {!found.data.items.length && <li className="p-4 text-center text-sm text-muted">Foydalanuvchi topilmadi.</li>}
            </ul>
          )}
          {!query && <p className="mt-3 text-center text-sm text-muted">Admin boʻladigan odam avval botni ochgan boʻlishi kerak.</p>}
        </div>
      )}
    </Modal>
  );
}

export default function Admins() {
  const { data, failed, reload } = useLoad<{ items: AdminMemberDto[]; ownerLocked: boolean }>("/admin/admins");
  const { busy, error, run } = useAction(reload);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ member: AdminMemberDto; permissions: string[] } | null>(null);
  const [removing, setRemoving] = useState<AdminMemberDto | null>(null);
  const [promoting, setPromoting] = useState<AdminMemberDto | null>(null);
  const [word, setWord] = useState("");

  if (failed) return <LoadError onRetry={() => void reload()} />;
  if (!data) return <SkeletonList rows={3} />;
  const nameOf = (m: AdminMemberDto) => m.name ?? `ID ${m.telegramId}`;
  const path = (m: AdminMemberDto) => `/admin/admins/${encodeURIComponent(m.telegramId)}`;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <button type="button" onClick={() => setAdding(true)} className="btn rounded-full bg-brand text-on-brand" data-testid="admin-add">
          <Plus className="size-4" aria-hidden="true" />
          Admin qoʻshish
        </button>
      </div>
      {notice && (
        <p role="status" className="mb-4 rounded-2xl bg-brand-soft p-3 text-sm text-brand-strong">
          {notice}
        </p>
      )}
      <ActionError code={error} />
      <ul className="card divide-y divide-line">
        {data.items.map((m) => (
          <li key={m.telegramId} className="flex flex-wrap items-center gap-3 p-4" data-testid="admin-row">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-strong" aria-hidden="true">
              {nameOf(m).charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 basis-40">
              <p className="break-words font-semibold">
                {nameOf(m)}
                <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium">{m.role === "owner" ? "Asosiy admin" : "Kichik admin"}</span>
              </p>
              <p className="break-words text-sm text-muted">{[m.username ? `@${m.username}` : `ID ${m.telegramId}`, m.addedAt && `qoʻshilgan: ${when(m.addedAt)}`].filter(Boolean).join(" · ")}</p>
              {m.role === "admin" && <p className="mt-1 text-xs text-muted">{m.permissions.length ? PERMISSIONS.filter(([key]) => m.permissions.includes(key)).map(([, label]) => label).join(" · ") : "Ruxsat berilmagan"}</p>}
            </div>
            {m.role === "admin" && (
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => setEditing({ member: m, permissions: m.permissions })} className="btn border border-line px-0 w-11" aria-label={`${nameOf(m)}: ruxsatlarni tahrirlash`} data-testid="admin-edit">
                  <Pencil className="size-4" aria-hidden="true" />
                </button>
                {!data.ownerLocked && (
                  <button type="button" disabled={busy} onClick={() => { setWord(""); setPromoting(m); }} className="btn border border-line px-0 w-11" aria-label={`${nameOf(m)}: asosiy admin qilish`}>
                    <Crown className="size-4" aria-hidden="true" />
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => setRemoving(m)} className="btn border border-line px-0 w-11 text-[var(--down)]" aria-label={`${nameOf(m)}: adminlikdan olib tashlash`} data-testid="admin-remove">
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
            )}
          </li>
        ))}
        {!data.items.length && <li className="p-8 text-center text-muted">Hali admin yoʻq.</li>}
      </ul>

      <AddModal
        open={adding}
        onClose={() => setAdding(false)}
        onAdded={async (notified) => {
          setNotice(notified ? "Admin qoʻshildi, unga botda xabar yuborildi." : "Admin qoʻshildi, lekin botdan xabar yetib bormadi. Unga botda /start bosishni ayting.");
          await reload();
        }}
      />
      <Modal open={editing !== null} title={editing ? nameOf(editing.member) : ""} onClose={() => setEditing(null)}>
        {editing && (
          <div className="space-y-4">
            <Checks value={editing.permissions} onChange={(permissions) => setEditing({ ...editing, permissions })} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="btn border border-line">
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn bg-brand text-on-brand"
                data-testid="admin-save"
                onClick={() => {
                  const { member, permissions } = editing;
                  setEditing(null);
                  setNotice(null);
                  void run(() => api(path(member), { method: "PATCH", body: { permissions } }));
                }}
              >
                Saqlash
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={removing !== null} title="Adminlikdan olib tashlash" onClose={() => setRemoving(null)}>
        {removing && (
          <div className="space-y-4">
            <p className="text-sm">
              <strong>{nameOf(removing)}</strong> admin panelga kira olmay qoladi.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRemoving(null)} className="btn border border-line">
                Bekor qilish
              </button>
              <button
                type="button"
                className="btn bg-red-600 text-white"
                data-testid="admin-remove-confirm"
                onClick={() => {
                  const target = removing;
                  setRemoving(null);
                  setNotice(null);
                  void run(() => api(path(target), { method: "DELETE" }));
                }}
              >
                Olib tashlash
              </button>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={promoting !== null} title="Asosiy adminlikni topshirish" onClose={() => setPromoting(null)}>
        {promoting && (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const target = promoting;
              setPromoting(null);
              // Muvaffaqiyatdan keyin bu sahifa bizga yopiladi: panel qaytadan yuklanadi.
              void api(`${path(target)}/make-owner`, { method: "POST", body: { confirm: word } }).then(
                () => window.location.assign("/admin"),
                () => void run(() => api(`${path(target)}/make-owner`, { method: "POST", body: { confirm: word } })),
              );
            }}
          >
            <p className="text-sm">
              Asosiy admin bitta boʻladi. <strong>{nameOf(promoting)}</strong> asosiy admin boʻladi, siz esa kichik adminga aylanasiz va adminlar hamda sozlamalarni boshqara olmaysiz. Ortga faqat yangi asosiy admin qaytara oladi.
            </p>
            <label className="block text-sm font-medium">
              Tasdiqlash uchun <code>ASOSIY</code> deb yozing
              <input className="field mt-1" value={word} onChange={(e) => setWord(e.target.value)} autoComplete="off" />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPromoting(null)} className="btn border border-line">
                Bekor qilish
              </button>
              <button type="submit" disabled={word !== "ASOSIY"} className="btn bg-red-600 text-white">
                Topshirish
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
