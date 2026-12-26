import Link from "next/link";
import { db, t, eq, desc } from "@applyonce/db";
import { PageHeader } from "@applyonce/ui";
import { InboxToggle } from "@/components/admin/user-actions";
export const dynamic = "force-dynamic";

export default async function AdminInbox({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "open" } = await searchParams;
  const st = status === "closed" ? "closed" : "open";
  const rows = await db.select().from(t.contactMessages).where(eq(t.contactMessages.status, st)).orderBy(desc(t.contactMessages.createdAt)).limit(200);
  return (
    <>
      <PageHeader title="Support inbox" subtitle="Messages from the public contact form. Reply from your support mailbox." />
      <div className="mb-4 flex gap-2 text-sm">{(["open", "closed"] as const).map((s) => <Link key={s} href={`?status=${s}`} className={`rounded-pill border px-3 py-1.5 ${s === st ? "border-brand-500 bg-brand-50 text-brand-700" : "border-line"}`}>{s === "open" ? "Open" : "Done"}</Link>)}</div>
      {rows.length === 0 ? <div className="card p-8 text-center text-ink-2">Nothing here.</div> : (
        <ul className="grid gap-3">{rows.map((m) => (
          <li key={m.id} className="card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><div><span className="mr-2 rounded-pill bg-surface-2 px-2 py-0.5 text-xs font-semibold uppercase">{m.topic}</span><b>{m.name}</b> · <a className="text-brand-600 underline" href={`mailto:${m.email}?subject=${encodeURIComponent("Re: your message to ApplyOnce")}`}>{m.email}</a></div><div className="flex items-center gap-3 text-xs text-ink-3">{m.createdAt.toLocaleString("en-IN")}<InboxToggle id={m.id} status={m.status} /></div></div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink-2">{m.message}</p>
          </li>))}</ul>
      )}
    </>
  );
}
