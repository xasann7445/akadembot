import type { AdminStatsDto, AdminTotals } from "@akadembot/shared";
import type { Db } from "../db.js";
import { getSetting } from "../lib/settings.js";

const DAY = 86_400_000;
/** Toshkent vaqti: UTC+5, yozgi vaqt yoʻq. */
const OFFSET = 5 * 3_600_000;

const localDate = (time: number) => new Date(time + OFFSET).toISOString().slice(0, 10);

type Row = { day: Date; value: number };

const empty = (): AdminTotals => ({ users: 0, jobs: 0, revenue: 0, serviceSales: 0, aiCost: 0, profit: 0 });

export async function adminStats(db: Db, now = Date.now()): Promise<Omit<AdminStatsDto, "generationAvailable">> {
  const dates = Array.from({ length: 30 }, (_, i) => localDate(now - (29 - i) * DAY));
  const from = new Date(Date.parse(`${dates[0]}T00:00:00Z`) - OFFSET);

  const [users, jobs, revenue, sales, cost, fx, topups, support, failedJobs] = await Promise.all([
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "createdAt" + interval '5 hours') AS day, count(*)::float8 AS value FROM "User" WHERE "createdAt" >= ${from} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "createdAt" + interval '5 hours') AS day, count(*)::float8 AS value FROM "Job" WHERE "createdAt" >= ${from} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "reviewedAt" + interval '5 hours') AS day, sum("amount")::float8 AS value FROM "TopUpRequest" WHERE "status" = 'APPROVED' AND "reviewedAt" >= ${from} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "finishedAt" + interval '5 hours') AS day, sum("price")::float8 AS value FROM "Job" WHERE "chargeState" = 'CAPTURED' AND "finishedAt" >= ${from} GROUP BY 1`,
    db.$queryRaw<Row[]>`SELECT date_trunc('day', "createdAt" + interval '5 hours') AS day, sum("costUsd")::float8 AS value FROM "ApiUsage" WHERE "createdAt" >= ${from} GROUP BY 1`,
    getSetting(db, "fx.usdUzs"),
    db.topUpRequest.count({ where: { status: "PENDING" } }),
    db.supportMessage.count({ where: { fromAdmin: false, readAt: null } }),
    db.job.count({ where: { status: "FAILED", createdAt: { gte: new Date(now - 7 * DAY) } } }),
  ]);

  const byDay = new Map(dates.map((date) => [date, { ...empty(), date }]));
  const add = (rows: Row[], key: keyof AdminTotals, factor = 1) => {
    for (const row of rows) {
      const entry = byDay.get(row.day.toISOString().slice(0, 10));
      if (entry) entry[key] += row.value * factor;
    }
  };
  add(users, "users");
  add(jobs, "jobs");
  add(revenue, "revenue");
  add(sales, "serviceSales");
  add(cost, "aiCost", fx);

  const days = [...byDay.values()].map((d) => ({ ...d, aiCost: Math.round(d.aiCost), profit: Math.round(d.revenue - d.aiCost) }));
  const total = (count: number): AdminTotals => {
    const sum = empty();
    for (const day of days.slice(-count)) {
      for (const key of Object.keys(sum) as (keyof AdminTotals)[]) sum[key] += day[key];
    }
    return sum;
  };

  // "Hafta" – oxirgi 7 kun, "oy" – oxirgi 30 kun.
  return { today: total(1), week: total(7), month: total(30), days, pending: { topups, support, failedJobs } };
}
