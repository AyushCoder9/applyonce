import type { Metadata } from "next";
import Link from "next/link";
import { Plug } from "lucide-react";
import { db, t, eq, and, gt, desc } from "@applyonce/db";
import { PageHeader, Callout } from "@applyonce/ui";
import { requireUser } from "@/lib/session";
import { ExtensionInstall } from "@/components/saas/extension-install";
import { RevokeExtension } from "./revoke";

export const metadata: Metadata = { title: "Browser extension" };

export default async function ExtensionPage() {
  const s = await requireUser("/app/extension");
  const [flag, tokens] = await Promise.all([
    db.query.flags.findFirst({ where: eq(t.flags.key, "extension") }),
    db.select({ id: t.session.id, createdAt: t.session.createdAt, expiresAt: t.session.expiresAt }).from(t.session)
      .where(and(eq(t.session.userId, s.user.id), eq(t.session.userAgent, "applyonce-extension"), gt(t.session.expiresAt, new Date()))).orderBy(desc(t.session.createdAt)),
  ]);
  return (
    <>
      <PageHeader title="Browser extension" subtitle="Fill any application form on any website from your profile — one click, documents included."
        actions={<Link href="/app/extension/connect" className="cta inline-flex items-center gap-2 px-4 py-2.5 text-sm"><Plug className="size-4" />Connect a browser</Link>} />
      {flag && !flag.enabled && <Callout tone="warning" title="The extension is paused right now">Back soon.</Callout>}
      <ExtensionInstall signedIn />
      <section className="card mt-4 p-5">
        <h2 className="font-display text-lg font-bold">Connected browsers</h2>
        {tokens.length === 0 ? <p className="mt-2 text-sm text-ink-2">None yet. Install the extension and press <b>Connect a browser</b>.</p> : (
          <ul className="mt-2 divide-y divide-line">{tokens.map((k) => (
            <li key={k.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span>Connected {k.createdAt.toLocaleDateString("en-IN")} · expires {k.expiresAt.toLocaleDateString("en-IN")}</span>
              <RevokeExtension id={k.id} />
            </li>))}</ul>
        )}
      </section>
    </>
  );
}
