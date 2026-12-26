import type { Metadata } from "next";
import Link from "next/link";
import { Check, Building2 } from "lucide-react";
import { Container } from "@/components/public/blocks";
import { PLANS } from "@/lib/plans";
import { FAQ } from "@/lib/faq";

export const metadata: Metadata = { title: "Pricing", description: "Free forever for a few applications a month. Pro for ₹149/month or ₹1,490/year — unlimited autofill, AI answers and PDF forms." };

export default function PricingPage() {
  const billing = FAQ.filter((f) => f.group === "Plans & billing");
  return (
    <Container className="py-14 md:py-20">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="font-display text-4xl font-bold md:text-5xl">Simple pricing</h1>
        <p className="mt-3 text-lg text-ink-2">Start free. Upgrade when application season gets busy. Cancel any time.</p>
      </div>
      <div className="mx-auto mt-12 grid max-w-5xl gap-5 md:grid-cols-3">
        <Plan name={PLANS.free.name} price="₹0" period="forever" tagline={PLANS.free.tagline} features={PLANS.free.features} cta={<Link href="/auth/login?mode=register" className="block rounded-pill border border-line bg-surface py-3 text-center font-semibold hover:bg-surface-2">Start free</Link>} />
        <Plan highlight name={PLANS.pro.name} price={`₹${PLANS.pro.price.month}`} period="/ month" note={`or ₹${PLANS.pro.price.year.toLocaleString("en-IN")}/year — 2 months free`} tagline={PLANS.pro.tagline} features={PLANS.pro.features} cta={<Link href="/auth/login?mode=register&next=/app/billing" className="cta block py-3 text-center">Get Pro</Link>} />
        <Plan name="Institutions" price="Custom" period="" icon={<Building2 className="size-5" />} tagline="Exam boards, universities, scholarships, employers, banks" features={["'Apply with ApplyOnce' button & SDK", "Signed, consented applicant data", "Per-field source & evidence readiness", "Webhooks, team roles, sandbox keys", "Per-application pricing, volume discounts"]} cta={<Link href="/contact?topic=sales" className="block rounded-pill border border-line bg-surface py-3 text-center font-semibold hover:bg-surface-2">Talk to sales</Link>} />
      </div>
      <p className="mt-6 text-center text-sm text-ink-3">Prices in INR, inclusive of applicable taxes. Students: the Free plan covers most single-exam seasons.</p>
      <div className="mx-auto mt-16 max-w-3xl">
        <h2 className="font-display text-2xl font-bold">Billing questions</h2>
        <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
          {billing.map((f) => <details key={f.q} className="p-5"><summary className="cursor-pointer font-semibold">{f.q}</summary><p className="mt-2 text-ink-2">{f.a}</p></details>)}
        </div>
      </div>
    </Container>
  );
}

function Plan({ name, price, period, note, tagline, features, cta, highlight, icon }: { name: string; price: string; period: string; note?: string; tagline: string; features: string[]; cta: React.ReactNode; highlight?: boolean; icon?: React.ReactNode }) {
  return (
    <section className={`card flex flex-col p-6 ${highlight ? "border-2 border-brand-500 shadow-lg" : ""}`}>
      {highlight && <span className="mb-3 self-start rounded-pill bg-brand-500 px-3 py-1 text-xs font-bold text-white">Most popular</span>}
      <h2 className="flex items-center gap-2 font-display text-2xl font-bold">{icon}{name}</h2>
      <p className="mt-1 text-sm text-ink-2">{tagline}</p>
      <div className="mt-5"><span className="font-display text-4xl font-bold">{price}</span> <span className="text-ink-2">{period}</span></div>
      {note && <div className="text-sm text-verified-700">{note}</div>}
      <ul className="my-6 grid flex-1 gap-2 text-sm">{features.map((f) => <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-verified-500" />{f}</li>)}</ul>
      {cta}
    </section>
  );
}
