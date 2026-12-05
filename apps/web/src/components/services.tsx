"use client";

import Link from "next/link";
import {
  BookOpen,
  BookText,
  ClipboardList,
  FileText,
  GraduationCap,
  Grid3x3,
  Languages,
  ListChecks,
  NotebookPen,
  PenLine,
  Presentation,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { SERVICES, type ServiceCategory, type ServiceId } from "@akadembot/shared";
import { usePreferences } from "./preferences";
import { SoonBadge } from "./ui";

export const SERVICE_ICONS: Record<ServiceId, LucideIcon> = {
  presentation: Presentation,
  essay: PenLine,
  referat: FileText,
  independent: NotebookPen,
  coursework: GraduationCap,
  thesis: BookText,
  lessonPlan: ClipboardList,
  summary: BookOpen,
  translation: Languages,
  resume: UserRound,
  test: ListChecks,
  crossword: Grid3x3,
};

export function ServiceGrid({ category }: { category: ServiceCategory }) {
  const { t } = usePreferences();
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {SERVICES.filter((s) => s.category === category).map((service) => {
        const Icon = SERVICE_ICONS[service.id];
        const info = t.services[service.id];
        const body = (
          <>
            <span
              className={`grid size-11 shrink-0 place-items-center rounded-xl ${
                service.available ? "bg-brand-soft text-brand" : "bg-surface-2 text-muted"
              }`}
            >
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2 font-semibold">
                {info.name}
                {!service.available && <SoonBadge />}
              </span>
              <span className="block text-sm text-muted">{info.text}</span>
            </span>
          </>
        );
        return (
          <li key={service.id}>
            {service.available ? (
              <Link href={`/create/${service.id}`} className="card flex h-full gap-3 p-4 hover:border-brand">
                {body}
              </Link>
            ) : (
              <div className="card flex h-full gap-3 p-4">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
