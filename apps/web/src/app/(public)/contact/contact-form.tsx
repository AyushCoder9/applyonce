"use client";
import { useState } from "react";

export function ContactForm({ topic }: { topic: string }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  async function submit(form: HTMLFormElement) {
    setState("sending"); setErr(null);
    const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
    const r = await fetch("/api/v1/contact", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
    const j = await r.json().catch(() => ({})) as { ok?: boolean; error?: { message?: string } };
    if (r.ok && j.ok) setState("sent"); else { setState("error"); setErr(j.error?.message ?? "Couldn't send. Try again."); }
  }
  if (state === "sent") return <div className="card p-8"><h2 className="font-display text-2xl font-bold">Thanks — message received.</h2><p className="mt-2 text-ink-2">We'll reply by email within one working day.</p></div>;
  const field = "rounded-md border border-line bg-surface px-3 py-2.5";
  return (
    <form className="card grid gap-4 p-6" onSubmit={(e) => { e.preventDefault(); void submit(e.currentTarget); }}>
      <label className="grid gap-1 text-sm font-medium">Your name<input name="name" required maxLength={120} className={field} autoComplete="name" /></label>
      <label className="grid gap-1 text-sm font-medium">Email<input name="email" type="email" required maxLength={200} className={field} autoComplete="email" /></label>
      <label className="grid gap-1 text-sm font-medium">Topic<select name="topic" defaultValue={topic} className={field}><option value="support">Support</option><option value="sales">Sales / institutions</option><option value="privacy">Privacy / data request</option><option value="other">Something else</option></select></label>
      <label className="grid gap-1 text-sm font-medium">Message<textarea name="message" required minLength={10} maxLength={5000} rows={6} className={field} /></label>
      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      {err && <p className="text-sm text-danger-500" role="alert">{err}</p>}
      <button className="cta py-3 disabled:opacity-60" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send message"}</button>
    </form>
  );
}
