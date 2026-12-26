import type { Metadata } from "next";
import { Check } from "lucide-react";
import { PageHeader, Callout } from "@applyonce/ui";
import { requireUser } from "@/lib/session";
import { planFor, usageFor, stripeConfigured } from "@/lib/billing";
import { PLANS, METRIC_LABEL, UNLIMITED, type Metric } from "@/lib/plans";
import { CheckoutButtons, PortalButton } from "@/components/saas/billing-actions";

export const metadata: Metadata = { title: "Plan & billing" };

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const s = await requireUser("/app/billing");
  const { checkout } = await searchParams;
  const [{ plan, sub }, used] = await Promise.all([planFor(s.user.id), usageFor(s.user.id)]);
  const p = PLANS[plan];
  const renews = sub?.currentPeriodEnd ? sub.currentPeriodEnd.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : null;
  return (
    <>
      <PageHeader title="Plan & billing" subtitle="Your plan, this month's usage and invoices." />
      {checkout === "success" && <Callout tone="success" title="Welcome to Pro!">Your payment went through. It can take a few seconds for the plan to show here — refresh if it still says Free.</Callout>}
      {checkout === "cancelled" && <Callout tone="info" title="Checkout cancelled">No payment was taken.</Callout>}
      {sub?.status === "past_due" && <Callout tone="warning" title="Payment failed">Your last payment didn't go through. Update your card to keep Pro.</Callout>}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <section className="card p-5">
          <div className="flex items-start justify-between gap-3">
            <div><div className="text-sm text-ink-2">Current plan</div><div className="font-display text-3xl font-bold">{p.name}</div>
              {plan === "pro" && renews && <div className="mt-1 text-sm text-ink-2">{sub?.cancelAtPeriodEnd ? `Ends on ${renews}` : `${sub?.provider === "manual" ? "Complimentary until" : "Renews on"} ${renews}`}{sub?.interval ? ` · billed ${sub.interval === "year" ? "yearly" : "monthly"}` : ""}</div>}
            </div>
            {plan === "pro" && <span className="rounded-pill bg-brand-500 px-3 py-1 text-xs font-bold text-white">PRO</span>}
          </div>
          <h3 className="mt-6 text-sm font-semibold text-ink-2">Usage this month</h3>
          <ul className="mt-2 grid gap-3">
            {(Object.keys(METRIC_LABEL) as Metric[]).map((m) => {
              const limit = p.limits[m]; const n = used[m];
              return <li key={m}><div className="flex justify-between text-sm"><span>{METRIC_LABEL[m]}</span><span className="tabular text-ink-2">{n}{limit >= UNLIMITED ? " · unlimited" : ` / ${limit}`}</span></div>
                {limit < UNLIMITED && <div className="mt-1 h-2 rounded-pill bg-surface-2"><div className={`h-2 rounded-pill ${n >= limit ? "bg-danger-500" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (n / limit) * 100)}%` }} /></div>}</li>;
            })}
          </ul>
          <p className="mt-3 text-xs text-ink-3">Counters reset on the 1st of each month (UTC).</p>
          {sub?.provider === "stripe" && <div className="mt-6"><PortalButton /></div>}
        </section>
        {plan === "free" && (
          <section className="card border-brand-200 p-5">
            <div className="font-display text-xl font-bold">ApplyOnce Pro</div>
            <p className="text-sm text-ink-2">{PLANS.pro.tagline}. Cancel any time.</p>
            <ul className="my-4 grid gap-2 text-sm">{PLANS.pro.features.map((f) => <li key={f} className="flex gap-2"><Check className="size-4 shrink-0 text-verified-500" />{f}</li>)}</ul>
            <CheckoutButtons configured={stripeConfigured()} />
            <p className="mt-3 text-xs text-ink-3">Prices include GST where applicable. Secure checkout by Stripe — cards, UPI and wallets where available.</p>
          </section>
        )}
      </div>
    </>
  );
}
