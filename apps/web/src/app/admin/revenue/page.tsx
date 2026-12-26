import { db, t, eq, and, gt, count, dsql, inArray } from "@applyonce/db";
import { StatTile, PageHeader } from "@applyonce/ui";
import { PLANS, usagePeriod } from "@/lib/plans";
import { stripeConfigured } from "@/lib/billing";
import { aiConfigured } from "@/lib/ai";
export const dynamic = "force-dynamic";

const inr = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

export default async function AdminRevenue() {
  const since30 = new Date(Date.now() - 30 * 86_400_000);
  const [subs, [{ n: signups30 } = { n: 0 }], [{ n: users } = { n: 0 }], usage, [{ n: drafts30 } = { n: 0 }]] = await Promise.all([
    db.select({ interval: t.subscriptions.interval, provider: t.subscriptions.provider, n: count() }).from(t.subscriptions)
      .where(and(eq(t.subscriptions.plan, "pro"), inArray(t.subscriptions.status, ["active", "trialing", "past_due"]))).groupBy(t.subscriptions.interval, t.subscriptions.provider),
    db.select({ n: count() }).from(t.user).where(gt(t.user.createdAt, since30)),
    db.select({ n: count() }).from(t.user),
    db.select({ metric: t.usageCounters.metric, total: dsql<number>`sum(${t.usageCounters.count})::int`, users: count() }).from(t.usageCounters).where(eq(t.usageCounters.period, usagePeriod())).groupBy(t.usageCounters.metric),
    db.select({ n: count() }).from(t.applications).where(and(eq(t.applications.source, "extension"), gt(t.applications.createdAt, since30))),
  ]);
  const paid = subs.filter((s) => s.provider === "stripe");
  const monthly = paid.filter((s) => s.interval === "month").reduce((a, s) => a + s.n, 0);
  const yearly = paid.filter((s) => s.interval === "year").reduce((a, s) => a + s.n, 0);
  const comp = subs.filter((s) => s.provider !== "stripe").reduce((a, s) => a + s.n, 0);
  const mrr = monthly * PLANS.pro.price.month + yearly * (PLANS.pro.price.year / 12);
  const u = (m: string) => usage.find((x) => x.metric === m);
  return (
    <>
      <PageHeader title="Revenue & usage" subtitle={`List-price estimate. Stripe is the source of truth for payouts, refunds and tax. Payments ${stripeConfigured() ? "configured" : "NOT configured"} · AI ${aiConfigured() ? "configured" : "NOT configured"}.`} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Estimated MRR" value={inr(mrr)} delta={`ARR ${inr(mrr * 12)}`} tone="verified" />
        <StatTile label="Paying Pro users" value={monthly + yearly} delta={`${monthly} monthly · ${yearly} yearly`} />
        <StatTile label="Complimentary Pro" value={comp} />
        <StatTile label="Conversion" value={`${users ? ((100 * (monthly + yearly)) / users).toFixed(1) : "0"}%`} delta={`${users} total users`} />
        <StatTile label="Sign-ups (30 days)" value={signups30} />
        <StatTile label="Forms filled via extension (30 days)" value={drafts30} />
        <StatTile label="Autofills this month" value={u("autofill")?.total ?? 0} delta={`${u("autofill")?.users ?? 0} users`} />
        <StatTile label="AI calls this month" value={u("ai")?.total ?? 0} delta={`${u("ai")?.users ?? 0} users · PDFs ${u("pdf")?.total ?? 0}`} />
      </div>
    </>
  );
}
