"use client";
import { useState } from "react";
import { api } from "@/components/vault/i18n";

export function CheckoutButtons({ configured }: { configured: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function go(interval: "month" | "year") {
    setBusy(interval); setErr(null);
    try { const { url } = await api<{ url: string }>("/billing/checkout", { method: "POST", json: { interval } }); window.location.href = url; }
    catch (e) { setErr((e as Error).message); setBusy(null); }
  }
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="cta px-5 py-2.5 text-sm disabled:opacity-60" disabled={!!busy || !configured} onClick={() => go("year")}>{busy === "year" ? "Opening checkout…" : "Go Pro yearly — ₹1,490"}</button>
        <button type="button" className="rounded-pill border border-line bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2 disabled:opacity-60" disabled={!!busy || !configured} onClick={() => go("month")}>{busy === "month" ? "Opening checkout…" : "Monthly — ₹149"}</button>
      </div>
      {!configured && <p className="text-xs text-ink-3">Payments are being switched on. Check back soon.</p>}
      {err && <p className="text-sm text-danger-500" role="alert">{err}</p>}
    </div>
  );
}

export function PortalButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="grid gap-1">
      <button type="button" className="rounded-pill border border-line bg-surface px-5 py-2.5 text-sm font-semibold hover:bg-surface-2 disabled:opacity-60" disabled={busy}
        onClick={async () => { setBusy(true); setErr(null); try { const { url } = await api<{ url: string }>("/billing/portal", { method: "POST" }); window.location.href = url; } catch (e) { setErr((e as Error).message); setBusy(false); } }}>
        {busy ? "Opening…" : "Manage billing, invoices & cancellation"}
      </button>
      {err && <p className="text-sm text-danger-500" role="alert">{err}</p>}
    </div>
  );
}
