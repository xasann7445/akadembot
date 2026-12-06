import type { AdminServiceStatDto, AdminStatsDto, AdminTotals } from "@akadembot/shared";
import type { Db } from "../db.js";
import { getSetting } from "../lib/settings.js";

const SERVICE_KEYS = ["essay", "referat", "independent_work", "presentation_standard", "presentation_premium", "summary"];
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

  const unit = await db.$queryRaw<{ key: string; jobs: number; price: number; cost: number }[]>`
    SELECT CASE WHEN j."service" = 'presentation' THEN 'presentation_' || CASE WHEN j."input"->>'tier' = 'premium' THEN 'premium' ELSE 'standard' END
                WHEN j."service" = 'independent' THEN 'independent_work' ELSE j."service" END AS key,
           count(*)::float8 AS jobs, avg(j."price")::float8 AS price,
           avg(COALESCE((SELECT sum(u."costUsd") FROM "ApiUsage" u WHERE u."jobId" = j."id"), 0))::float8 AS cost
    FROM "Job" j WHERE j."chargeState" = 'CAPTURED' AND j."finishedAt" >= ${from} GROUP BY 1`;
  const services: AdminServiceStatDto[] = SERVICE_KEYS.map((key) => {
    const row = unit.find((r) => r.key === key);
    if (!row) return { key, jobs: 0, avgPrice: 0, avgAiCost: 0, marginPercent: null };
    const avgAiCost = row.cost * fx;
    return { key, jobs: row.jobs, avgPrice: Math.round(row.price), avgAiCost: Math.round(avgAiCost), marginPercent: row.price > 0 ? Math.round(((row.price - avgAiCost) / row.price) * 1000) / 10 : null };
  });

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
  return { today: total(1), week: total(7), month: total(30), days, pending: { topups, support, failedJobs }, services };
}
