import type { Metadata } from "next";
import { Prose, H2, P, Block, UL } from "@/components/public/blocks";

export const metadata: Metadata = { title: "About", description: "Why ApplyOnce exists: Indians re-type the same details into hundreds of forms. We make that a one-time job." };

export default function AboutPage() {
  return (
    <Prose title="About ApplyOnce" intro="A student applying to colleges and scholarships in India types the same name, marks, category, income and address into dozens of portals — and resizes the same photo for each one. We think that should happen once.">
      <Block><H2>What we build</H2><P>A private, reusable profile that you control, a browser extension that fills any application form from it, a PDF form filler, and an 'Apply with ApplyOnce' integration for institutions that want clean, consented data instead of re-typed forms.</P></Block>
      <Block><H2>What we believe</H2><UL items={["You own your data. We never sell it or show ads.", "Every value keeps its source, so institutions can trust it and you can correct it.", "Automation should save typing, not take decisions: you always review and submit.", "AI should be useful and honest — it drafts, highlights, and never invents facts."]} /></Block>
      <Block><H2>Contact</H2><P>Questions, partnerships or press: use the contact page and we'll reply within one working day.</P></Block>
    </Prose>
  );
}
