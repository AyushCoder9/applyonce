import "server-only";
import { db, t, eq, and, dsql } from "@applyonce/db";
import { PLANS, usagePeriod, type Metric, type PlanId, type Interval } from "./plans";
import { ApiError } from "./api";
import { deploymentAppUrl } from "./urls";

const ACTIVE = new Set(["active", "trialing", "past_due"]); // past_due keeps access while Stripe retries the card

export async function planFor(userId: string): Promise<{ plan: PlanId; sub: typeof t.subscriptions.$inferSelect | null }> {
  const sub = (await db.query.subscriptions.findFirst({ where: eq(t.subscriptions.userId, userId) })) ?? null;
  const live = !!sub && sub.plan !== "free" && ACTIVE.has(sub.status) && (!sub.currentPeriodEnd || sub.currentPeriodEnd.getTime() > Date.now() - 3 * 86_400_000);
  return { plan: live ? (sub!.plan as PlanId) : "free", sub };
}

export async function usageFor(userId: string) {
  const rows = await db.select().from(t.usageCounters).where(and(eq(t.usageCounters.userId, userId), eq(t.usageCounters.period, usagePeriod())));
  const used = { autofill: 0, ai: 0, pdf: 0 } as Record<Metric, number>;
  for (const r of rows) if (r.metric in used) used[r.metric as Metric] = r.count;
  return used;
}

/**
 * Atomically count `n` uses of a metric against the user's plan limit.
 * Throws 402 QUOTA_EXCEEDED when the month's allowance is used up.
 */
export async function consume(userId: string, metric: Metric, n = 1) {
  const { plan } = await planFor(userId);
  const limit = PLANS[plan].limits[metric];
  const rows = await db.execute(dsql`
    insert into usage_counters (user_id, period, metric, count) values (${userId}, ${usagePeriod()}, ${metric}, ${n})
    on conflict (user_id, period, metric) do update set count = usage_counters.count + ${n}
    where usage_counters.count + ${n} <= ${limit}
    returning count`) as unknown as { count: number }[];
  if (!rows.length || rows[0]!.count > limit) {
    throw new ApiError(402, "QUOTA_EXCEEDED", plan === "free"
      ? `You've used this month's free ${metric === "ai" ? "AI answers" : metric === "pdf" ? "PDF fills" : "autofills"}. Upgrade to Pro for more.`
      : "You've reached this month's fair-use limit. It resets on the 1st.");
  }
  return { used: rows[0]!.count, limit, plan };
}

// ------------------------------------------------------------------ Stripe (REST, no SDK)

export const stripeConfigured = () => Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_PRO_MONTHLY && process.env.STRIPE_PRICE_PRO_YEARLY);
export const priceId = (interval: Interval) => interval === "year" ? process.env.STRIPE_PRICE_PRO_YEARLY! : process.env.STRIPE_PRICE_PRO_MONTHLY!;
export const intervalForPrice = (price?: string | null): Interval | null =>
  price === process.env.STRIPE_PRICE_PRO_YEARLY ? "year" : price === process.env.STRIPE_PRICE_PRO_MONTHLY ? "month" : null;

export async function stripe<T = Record<string, unknown>>(path: string, params?: Record<string, string>, method: "GET" | "POST" = "POST"): Promise<T> {
  if (!process.env.STRIPE_SECRET_KEY) throw new ApiError(503, "BILLING_NOT_CONFIGURED", "Payments are not configured yet.");
  const qs = method === "GET" && params ? `?${new URLSearchParams(params)}` : "";
  const res = await fetch(`https://api.stripe.com/v1/${path}${qs}`, {
    method,
    headers: { authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: method === "POST" && params ? new URLSearchParams(params) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const json = await res.json().catch(() => ({})) as T & { error?: { message?: string } };
  if (!res.ok) { console.error("stripe error", path, json.error?.message); throw new ApiError(502, "BILLING_PROVIDER_ERROR", "Payment provider error. Please try again."); }
  return json;
}

export async function createCheckout(user: { id: string; email?: string | null }, interval: Interval) {
  const { sub } = await planFor(user.id);
  const app = deploymentAppUrl();
  const params: Record<string, string> = {
    mode: "subscription",
    "line_items[0][price]": priceId(interval),
    "line_items[0][quantity]": "1",
    client_reference_id: user.id,
    "metadata[userId]": user.id,
    "subscription_data[metadata][userId]": user.id,
    allow_promotion_codes: "true",
    success_url: `${app}/app/billing?checkout=success`,
    cancel_url: `${app}/app/billing?checkout=cancelled`,
  };
  if (sub?.customerId) params.customer = sub.customerId;
  else if (user.email && !user.email.endsWith(".local")) params.customer_email = user.email;
  const session = await stripe<{ url: string }>("checkout/sessions", params);
  return session.url;
}

export async function createPortal(userId: string) {
  const { sub } = await planFor(userId);
  if (!sub?.customerId) throw new ApiError(400, "NO_BILLING_ACCOUNT", "You don't have a billing account yet.");
  const session = await stripe<{ url: string }>("billing_portal/sessions", { customer: sub.customerId, return_url: `${deploymentAppUrl()}/app/billing` });
  return session.url;
}

type StripeSub = {
  id: string; customer: string; status: string; cancel_at_period_end: boolean; metadata?: { userId?: string };
  current_period_end?: number; items?: { data?: { price?: { id?: string }; current_period_end?: number }[] };
};

/** Mirror a Stripe subscription object into our table. */
export async function syncSubscription(s: StripeSub, fallbackUserId?: string | null) {
  const existing = await db.query.subscriptions.findFirst({ where: eq(t.subscriptions.customerId, s.customer) });
  const userId = s.metadata?.userId ?? existing?.userId ?? fallbackUserId;
  if (!userId) { console.error("stripe: subscription without user", s.id); return; }
  const item = s.items?.data?.[0];
  const periodEnd = item?.current_period_end ?? s.current_period_end;
  const values = {
    userId, plan: s.status === "canceled" ? "free" : "pro", interval: intervalForPrice(item?.price?.id), status: s.status,
    provider: "stripe", customerId: s.customer, subscriptionId: s.id, cancelAtPeriodEnd: s.cancel_at_period_end,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
  };
  await db.insert(t.subscriptions).values(values).onConflictDoUpdate({ target: t.subscriptions.userId, set: values });
}

/** Admin "comp" grant: Pro without a Stripe subscription, until the given date. */
export async function grantPlan(userId: string, plan: PlanId, until: Date | null) {
  const values = { userId, plan, status: plan === "free" ? "inactive" : "active", provider: "manual", currentPeriodEnd: until, cancelAtPeriodEnd: false };
  await db.insert(t.subscriptions).values(values).onConflictDoUpdate({ target: t.subscriptions.userId, set: values });
}
