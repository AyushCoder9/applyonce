"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/components/vault/i18n";

export function RevokeExtension({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} className="rounded-pill px-3 py-1 text-danger-500 hover:bg-danger-50" onClick={async () => { setBusy(true); try { await api(`/me/sessions/${id}`, { method: "DELETE" }); } finally { router.refresh(); } }}>{busy ? "Revoking…" : "Disconnect"}</button>;
}
