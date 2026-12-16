import type { AdminOverviewDto, AdminRange } from "@akadembot/shared";
import type { Db } from "../db.js";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Toshkent vaqti: UTC+5, yozgi vaqt yoʻq. */
const OFFSET = 5 * HOUR;
const DAYS: Record<Exclude<AdminRange, "today">, number> = { "7d": 7, "30d": 30, "90d": 90 };

/**
 * Tanlangan davr va undan oldingi teng davr. "Bugun" — Toshkent kuni boshidan hozirgacha (kechagi shu soatgacha
 * bilan solishtiriladi), qolganlari bugunni ham qoʻshgan oxirgi N kalendar kun.
 */
function windows(range: AdminRange, now: number) {
  const todayStart = Math.floor((now + OFFSET) / DAY) * DAY - OFFSET;
  if (range === "today") return { from: todayStart, prevFrom: todayStart - DAY, prevTo: now - DAY, step: HOUR, buckets: Math.floor((now - todayStart) / HOUR) + 1 };
  const days = DAYS[range];
  const from = todayStart - (days - 1) * DAY;
  return { from, prevFrom: from - days * DAY, prevTo: now - days * DAY, step: DAY, buckets: days };
}

export async function adminOverview(db: Db, range: AdminRange, now = Date.now()): Promise<AdminOverviewDto> {
  const w = windows(range, now);
  const from = new Date(w.from);
  const to = new Date(now);
  const prevFrom = new Date(w.prevFrom);
  const prevTo = new Date(w.prevTo);
  const between = (gte: Date, lte: Date) => ({ gte, lte });
  const approved = (gte: Date, lte: Date) => ({ status: "APPROVED" as const, reviewedAt: between(gte, lte) });

  const [totalUsers, usersBefore, newUsers, prevUsers, revenue, prevRevenue, auto, prevAuto, byService, prevJobs, pending, userTimes, payments, jobTimes, prevUserTimes, prevPayments, prevJobTimes] = await Promise.all([
    db.user.count(),
    db.user.count({ where: { createdAt: { lt: from } } }),
    db.user.count({ where: { createdAt: between(from, to) } }),
    db.user.count({ where: { createdAt: between(prevFrom, prevTo) } }),
    db.topUpRequest.aggregate({ _sum: { amount: true }, where: approved(from, to) }),
    db.topUpRequest.aggregate({ _sum: { amount: true }, where: approved(prevFrom, prevTo) }),
    db.topUpRequest.count({ where: { ...approved(from, to), smsId: { not: null } } }),
    db.topUpRequest.count({ where: { ...approved(prevFrom, prevTo), smsId: { not: null } } }),
    db.job.groupBy({ by: ["service"], _count: true, where: { status: "DONE", finishedAt: between(from, to) } }),
    db.job.count({ where: { status: "DONE", finishedAt: between(prevFrom, prevTo) } }),
    db.topUpRequest.count({ where: { status: "PENDING", OR: [{ expiresAt: null }, { expiresAt: { gt: to } }] } }),
    db.user.findMany({ where: { createdAt: between(from, to) }, select: { createdAt: true } }),
    db.topUpRequest.findMany({ where: approved(from, to), select: { reviewedAt: true, amount: true } }),
    db.job.findMany({ where: { status: "DONE", finishedAt: between(from, to) }, select: { finishedAt: true } }),
    db.user.findMany({ where: { createdAt: between(prevFrom, prevTo) }, select: { createdAt: true } }),
    db.topUpRequest.findMany({ where: approved(prevFrom, prevTo), select: { reviewedAt: true, amount: true } }),
    db.job.findMany({ where: { status: "DONE", finishedAt: between(prevFrom, prevTo) }, select: { finishedAt: true } }),
  ]);

  const series = (start: number, users: { createdAt: Date }[], paid: { reviewedAt: Date | null; amount: number }[], done: { finishedAt: Date | null }[]) => {
    const points = Array.from({ length: w.buckets }, (_, i) => ({ at: new Date(start + i * w.step).toISOString(), users: 0, revenue: 0, jobs: 0 }));
    const add = (date: Date | null, key: "users" | "revenue" | "jobs", value = 1) => {
      const point = date && points[Math.floor((date.getTime() - start) / w.step)];
      if (point) point[key] += value;
    };
    for (const u of users) add(u.createdAt, "users");
    for (const p of paid) add(p.reviewedAt, "revenue", p.amount);
    for (const j of done) add(j.finishedAt, "jobs");
    return points;
  };

  const jobs = byService.reduce((sum, s) => sum + s._count, 0);
  return {
    range,
    kpis: {
      totalUsers: { value: totalUsers, previous: usersBefore },
      newUsers: { value: newUsers, previous: prevUsers },
      revenue: { value: revenue._sum.amount ?? 0, previous: prevRevenue._sum.amount ?? 0 },
      autoPayments: { value: auto, previous: prevAuto },
      jobs: { value: jobs, previous: prevJobs },
      pending: { value: pending, previous: null },
    },
    jobsByService: Object.fromEntries(byService.map((s) => [s.service, s._count])),
    points: series(w.from, userTimes, payments, jobTimes),
    previousPoints: series(w.prevFrom, prevUserTimes, prevPayments, prevJobTimes),
  };
}
