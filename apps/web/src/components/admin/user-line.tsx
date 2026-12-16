"use client";

import { useEffect, useState } from "react";
import type { AdminUserDto } from "@akadembot/shared";
import { som, when } from "./common";

export function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

/** Qidiruv natijasidagi bitta qator: harf, ism, @username, ID, balans, roʻyxatdan oʻtgan sana. */
export function UserLine({ user }: { user: AdminUserDto }) {
  return (
    <>
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft font-semibold text-brand-strong" aria-hidden="true">
        {user.name.trim().charAt(0).toUpperCase() || "?"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">
          {user.name}
          {user.blocked && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">Bloklangan</span>}
        </span>
        <span className="block truncate text-sm text-muted">{[user.username && `@${user.username}`, user.telegramId && `ID ${user.telegramId}`].filter(Boolean).join(" · ") || user.accounts.join(" · ")}</span>
      </span>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums">{som(user.realBalance + user.bonusBalance)}</span>
        <span className="block text-xs text-muted">{when(user.createdAt)}</span>
      </span>
    </>
  );
}
