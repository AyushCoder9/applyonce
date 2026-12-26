import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Lock, ScrollText, EyeOff, ArrowRight, MousePointerClick, Sparkles, FileText, Upload, Users, Building2 } from "lucide-react";
import { Container, Section, CtaLink } from "@/components/public/blocks";
import { AutofillDemo } from "@/components/public/autofill-demo";
import { FAQ } from "@/lib/faq";
import { PLANS } from "@/lib/plans";

export const metadata: Metadata = {
  title: "ApplyOnce — Fill your details once. Apply anywhere.",
  description: "One secure profile for every exam, scholarship, college, job and KYC form. Our browser extension fills any form in one click — photos, signatures and resumes included.",
  openGraph: { title: "ApplyOnce — Fill your details once. Apply anywhere.", description: "One profile. One click. Any application form.", type: "website" },
};

const FEATURES = [
  { I: MousePointerClick, t: "Fills any form, any website", d: "Text boxes, dropdowns, radio buttons, dates — even forms inside iframes. Known portals use tuned recipes; everything else is read the way a person reads it." },
  { I: Upload, t: "Uploads documents for you", d: "Photo, signature, resume and certificates attach automatically — resized to each portal's KB and pixel limits." },
  { I: Sparkles, t: "AI for the hard parts", d: "Maps odd field names, drafts essay answers from your profile, and imports your resume. Drafts are highlighted for review." },
  { I: FileText, t: "PDF forms too", d: "Upload a fillable PDF, check the values, download it completed." },
  { I: Users, t: "Whole family", d: "Keep profiles for your children or parents and switch before filling." },
  { I: ShieldCheck, t: "You stay in control", d: "Never submits for you, never ticks declarations, never touches captcha or OTP fields." },
];

export default function Landing() {
  const top = FAQ.slice(0, 5);
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[520px] bg-[radial-gradient(70%_60%_at_20%_0%,var(--color-brand-50),transparent_70%)]" />
        <Container className="grid items-center gap-12 py-14 md:grid-cols-[1.05fr_1fr] md:py-24">
          <div className="rise">
            <div className="inline-flex items-center gap-2 rounded-pill border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2"><span className="size-1.5 rounded-pill bg-verified-500" />Exams · Scholarships · Colleges · Jobs · KYC</div>
            <h1 className="mt-5 font-display text-[44px] font-bold leading-[1.02] tracking-[-0.02em] sm:text-6xl md:text-[68px]">Fill your details once.<br />Apply anywhere.</h1>
            <p className="hi mt-3 text-xl font-medium text-brand-700 md:text-2xl">एक बार भरें। कहीं भी आवेदन करें।</p>
            <p className="mt-5 max-w-xl text-lg text-ink-2">Keep one secure profile. Our browser extension fills any application form in one click — names, marks, addresses, documents and even essay answers. You review and submit.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <CtaLink href="/auth/login?mode=register">Start free <ArrowRight className="size-5" /></CtaLink>
              <CtaLink href="/extension" variant="secondary">See the extension</CtaLink>
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
              {["Free plan, no card", "We never sell your data", "Delete everything any time"].map((x) => <li key={x} className="flex items-center gap-1.5"><ShieldCheck className="size-4 text-verified-500" />{x}</li>)}
            </ul>
          </div>
          <div className="rise" style={{ animationDelay: "120ms" }}><AutofillDemo /></div>
        </Container>
      </section>

      <Section eyebrow="How it works" title="Three steps. Then every form takes seconds.">
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            { t: "Build your profile", d: "Type it in, import your resume with AI, or pull verified records. Add your photo, signature and certificates once." },
            { t: "Add the extension", d: "Install for Chrome or Edge and connect it to your account in one click." },
            { t: "Press Fill on any form", d: "Review the highlighted fields, fix anything you like, and submit. Your tracker updates itself." },
          ].map((x, i) => <li key={x.t} className="card relative p-6"><span className="absolute right-5 top-4 font-display text-5xl font-bold text-brand-100">{i + 1}</span><h3 className="font-display text-xl font-bold">{x.t}</h3><p className="mt-2 text-ink-2">{x.d}</p></li>)}
        </ol>
      </Section>

      <Section className="border-y border-line bg-surface" eyebrow="Everything a real application needs" title="Not just autofill.">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((x) => <div key={x.t} className="rounded-lg p-5"><div className="grid size-11 place-items-center rounded-md bg-brand-50 text-brand-600"><x.I className="size-5" /></div><h3 className="mt-3 font-display text-lg font-bold">{x.t}</h3><p className="mt-1 text-ink-2">{x.d}</p></div>)}
        </div>
      </Section>

      <Section eyebrow="Privacy by design" title="Your data. Your consent.">
        <div className="grid gap-4 sm:grid-cols-2">
          {[
            { I: Lock, t: "Encrypted per person", d: "Sensitive values are encrypted with a key that exists only for you. Filling PAN or income needs a fresh OTP." },
            { I: EyeOff, t: "AI sees labels, not your life", d: "Field matching sends only the form's labels. Identifiers like Aadhaar, PAN and account numbers never go to a model." },
            { I: ScrollText, t: "A receipt for every share", d: "When an institution receives your data, you get a signed consent receipt — and can revoke it." },
            { I: ShieldCheck, t: "Export or erase any time", d: "Your rights under India's DPDP Act, one click away in Settings." },
          ].map((x) => <div key={x.t} className="flex gap-4 rounded-lg p-5"><div className="grid size-11 shrink-0 place-items-center rounded-md bg-verified-50 text-verified-700"><x.I className="size-5" /></div><div><h3 className="font-display text-lg font-bold">{x.t}</h3><p className="mt-1 text-ink-2">{x.d}</p></div></div>)}
        </div>
      </Section>

      <Section className="border-y border-line bg-surface" eyebrow="Pricing" title={`Free to start. Pro is ₹${PLANS.pro.price.month}/month.`} blurb="Free covers a few applications every month. Pro is for busy application season — unlimited autofill, more AI and PDF forms.">
        <div className="flex flex-wrap gap-3"><CtaLink href="/pricing">Compare plans</CtaLink><CtaLink href="/auth/login?mode=register" variant="secondary">Start free</CtaLink></div>
      </Section>

      <Section eyebrow="FAQ" title="Questions people ask">
        <div className="max-w-3xl divide-y divide-line rounded-xl border border-line bg-surface">
          {top.map((f) => <details key={f.q} className="p-5"><summary className="cursor-pointer font-semibold">{f.q}</summary><p className="mt-2 text-ink-2">{f.a}</p></details>)}
        </div>
        <p className="mt-4"><Link href="/faq" className="text-brand-600 underline">All questions</Link></p>
      </Section>

      <Section>
        <div className="rounded-xl bg-brand-500 px-6 py-10 text-white md:px-12 md:py-14">
          <div className="grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
            <div><div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.08em] text-brand-100"><Building2 className="size-4" />For exam boards, universities, scholarships, employers</div><h2 className="mt-2 font-display text-3xl font-bold md:text-4xl">Get clean, consented applicant data.</h2><p className="mt-3 max-w-xl text-brand-100">Add "Apply with ApplyOnce" and receive signed data with per-field sources instead of re-typed forms.</p></div>
            <div className="flex flex-wrap gap-3 md:justify-end"><Link href="/for-institutions" className="inline-flex items-center gap-2 rounded-pill bg-white px-6 py-3 font-semibold text-brand-700 hover:bg-brand-50">How it works</Link><Link href="/contact?topic=sales" className="inline-flex items-center gap-2 rounded-pill border border-white/40 px-6 py-3 font-semibold text-white hover:bg-white/10">Talk to sales</Link></div>
          </div>
        </div>
      </Section>
    </>
  );
}
