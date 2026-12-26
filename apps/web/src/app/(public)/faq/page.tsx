import type { Metadata } from "next";
import Link from "next/link";
import { Container } from "@/components/public/blocks";
import { FAQ } from "@/lib/faq";

export const metadata: Metadata = { title: "FAQ", description: "Answers about ApplyOnce: the autofill extension, AI, documents, privacy, plans and billing." };

export default function FaqPage() {
  const groups = [...new Set(FAQ.map((f) => f.group))];
  const ld = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) };
  return (
    <Container className="py-14 md:py-20">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl font-bold md:text-5xl">Frequently asked questions</h1>
        <p className="mt-3 text-lg text-ink-2">Can't find your answer? <Link href="/contact" className="text-brand-600 underline">Write to us</Link> — we reply within one working day.</p>
        {groups.map((g) => (
          <section key={g} className="mt-10">
            <h2 className="font-display text-2xl font-bold">{g}</h2>
            <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-surface">
              {FAQ.filter((f) => f.group === g).map((f) => (
                <details key={f.q} className="group p-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">{f.q}<span className="text-ink-3 transition group-open:rotate-45" aria-hidden>+</span></summary>
                  <p className="mt-3 text-ink-2">{f.a}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </Container>
  );
}
