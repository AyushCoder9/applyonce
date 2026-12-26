import Link from "next/link";
import { db, t, desc, or, eq, dsql } from "@applyonce/db";
import { PageHeader } from "@applyonce/ui";
import { UserActions } from "@/components/admin/user-actions";
export const dynamic = "force-dynamic";

export default async function AdminUsers({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const { q = "", page = "1" } = await searchParams;
  const p = Math.max(1, Number(page) || 1), size = 50;
  const term = q.trim().slice(0, 100);
  const where = term ? or(dsql`${t.user.name} ilike ${"%" + term + "%"}`, dsql`${t.user.email} ilike ${"%" + term + "%"}`, dsql`${t.user.phoneNumber} ilike ${"%" + term + "%"}`, eq(t.user.id, term)) : undefined;
  const rows = await db.select({ id: t.user.id, name: t.user.name, email: t.user.email, phone: t.user.phoneNumber, role: t.user.role, suspendedAt: t.user.suspendedAt, createdAt: t.user.createdAt, plan: t.subscriptions.plan, subStatus: t.subscriptions.status, provider: t.subscriptions.provider, periodEnd: t.subscriptions.currentPeriodEnd })
    .from(t.user).leftJoin(t.subscriptions, eq(t.subscriptions.userId, t.user.id)).where(where).orderBy(desc(t.user.createdAt)).limit(size + 1).offset((p - 1) * size);
  const more = rows.length > size;
  const isPro = (r: (typeof rows)[number]) => r.plan === "pro" && ["active", "trialing", "past_due"].includes(r.subStatus ?? "") && (!r.periodEnd || r.periodEnd.getTime() > Date.now());
  return (
    <>
      <PageHeader title="Users" subtitle="Search, support and moderate accounts. Every action is audited." />
      <form className="mb-4 flex gap-2"><input name="q" defaultValue={term} placeholder="Name, email, phone or user id" className="w-full max-w-md rounded-md border border-line bg-surface px-3 py-2 text-sm" /><button className="cta px-4 py-2 text-sm">Search</button></form>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface-2 text-left text-xs uppercase text-ink-3"><tr><th className="p-3">User</th><th className="p-3">Plan</th><th className="p-3">Role</th><th className="p-3">Joined</th><th className="p-3">Actions</th></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.slice(0, size).map((r) => (
              <tr key={r.id} className={r.suspendedAt ? "bg-danger-50/50" : ""}>
                <td className="p-3"><div className="font-medium">{r.name}{r.suspendedAt && <span className="ml-2 rounded-pill bg-danger-50 px-2 text-xs text-danger-500">suspended</span>}</div><div className="text-xs text-ink-3">{r.email?.endsWith("@phone.applyonce.local") ? "" : r.email} {r.phone}</div></td>
                <td className="p-3">{isPro(r) ? <span className="font-semibold text-brand-700">Pro</span> : "Free"}<div className="text-xs text-ink-3">{r.provider && r.plan === "pro" ? `${r.provider} · ${r.subStatus}` : ""}</div></td>
                <td className="p-3">{r.role}</td>
                <td className="p-3 text-ink-2">{r.createdAt.toLocaleDateString("en-IN")}</td>
                <td className="p-3"><UserActions id={r.id} role={r.role} suspended={!!r.suspendedAt} plan={isPro(r) ? "pro" : "free"} /></td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={5} className="p-6 text-center text-ink-2">No users match.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-3 text-sm">{p > 1 && <Link className="underline" href={`?q=${encodeURIComponent(term)}&page=${p - 1}`}>← Previous</Link>}{more && <Link className="underline" href={`?q=${encodeURIComponent(term)}&page=${p + 1}`}>Next →</Link>}</div>
    </>
  );
}
