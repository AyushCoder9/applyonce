"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@heroui/react";

const call = async (url: string, data: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? "Failed");
};

export function UserActions({ id, role, suspended, plan }: { id: string; role: string; suspended: boolean; plan: string }) {
  const router = useRouter(); const [, start] = useTransition(); const [busy, setBusy] = useState(false);
  const act = async (action: string, extra: Record<string, unknown> = {}, confirmText?: string) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true);
    try { await call(`/api/v1/admin/users/${id}`, { action, ...extra }); toast.success("Done"); start(() => router.refresh()); } catch (e) { toast.danger((e as Error).message); }
    setBusy(false);
  };
  const btn = "rounded-pill border border-line px-2.5 py-1 text-xs font-semibold hover:bg-surface-2 disabled:opacity-50";
  return (
    <div className="flex flex-wrap gap-1.5">
      {suspended ? <button className={btn} disabled={busy} onClick={() => act("unsuspend")}>Unsuspend</button>
        : <button className={`${btn} text-danger-500`} disabled={busy} onClick={() => act("suspend", {}, "Suspend this user and sign them out everywhere?")}>Suspend</button>}
      {plan === "pro" ? <button className={btn} disabled={busy} onClick={() => act("revoke_pro", {}, "Remove complimentary Pro?")}>Revoke Pro</button>
        : <button className={btn} disabled={busy} onClick={() => { const d = Number(prompt("Complimentary Pro for how many days?", "30")); if (d > 0) void act("grant_pro", { days: d }); }}>Grant Pro</button>}
      {role === "admin" ? <button className={btn} disabled={busy} onClick={() => act("remove_admin", {}, "Remove admin access?")}>Remove admin</button>
        : <button className={btn} disabled={busy} onClick={() => act("make_admin", {}, "Give this user full admin access?")}>Make admin</button>}
    </div>
  );
}

export function InboxToggle({ id, status }: { id: string; status: string }) {
  const router = useRouter(); const [, start] = useTransition();
  return <button className="rounded-pill border border-line px-2.5 py-1 text-xs font-semibold hover:bg-surface-2" onClick={async () => { try { await call(`/api/v1/admin/inbox/${id}`, { status: status === "open" ? "closed" : "open" }); start(() => router.refresh()); } catch (e) { toast.danger((e as Error).message); } }}>{status === "open" ? "Mark done" : "Reopen"}</button>;
}
