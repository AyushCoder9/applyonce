import type { Metadata } from "next";
import { Container } from "@/components/public/blocks";
import { ExtensionInstall } from "@/components/saas/extension-install";

export const metadata: Metadata = { title: "Autofill extension", description: "Fill any application form on any website from your ApplyOnce profile — photos, signatures and resumes included." };

export default function PublicExtensionPage() {
  return (
    <Container className="py-14 md:py-20">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl font-bold md:text-5xl">Fill any form in one click</h1>
        <p className="mt-3 text-lg text-ink-2">The ApplyOnce extension reads the form on your screen, fills it from your profile, attaches your documents and drafts the essay answers — then steps aside so you can review and submit.</p>
      </div>
      <div className="mt-10"><ExtensionInstall signedIn={false} /></div>
    </Container>
  );
}
