import type { Metadata } from "next";
import { Container } from "@/components/public/blocks";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = { title: "Contact", description: "Support, sales, partnerships and data-protection requests." };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  return (
    <Container className="py-14 md:py-20">
      <div className="grid gap-10 md:grid-cols-[1fr_1.2fr]">
        <div>
          <h1 className="font-display text-4xl font-bold md:text-5xl">Contact us</h1>
          <p className="mt-3 text-lg text-ink-2">We reply within one working day.</p>
          <ul className="mt-6 grid gap-3 text-ink-2">
            <li><b className="text-ink">Support</b> — problems with your account, the extension or a form.</li>
            <li><b className="text-ink">Sales</b> — institutions, coaching centres and CSCs.</li>
            <li><b className="text-ink">Privacy</b> — data-protection requests. You can also export or delete your data yourself in Settings, or use <a href="/dpo" className="text-brand-600 underline">Your data rights</a>.</li>
          </ul>
        </div>
        <ContactForm topic={["support", "sales", "privacy", "other"].includes(topic ?? "") ? topic! : "support"} />
      </div>
    </Container>
  );
}
