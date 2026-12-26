"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles, Upload } from "lucide-react";

/** "Import from resume": PDF → AI proposals → review on the document page. */
export function ResumeImport({ enabled }: { enabled: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function upload(file: File) {
    setBusy(true); setErr(null);
    const fd = new FormData(); fd.set("file", file);
    const r = await fetch("/api/v1/ai/import-resume", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({})) as { ok?: boolean; data?: { documentId: string }; error?: { message?: string } };
    setBusy(false);
    if (!r.ok || !j.ok) { setErr(j.error?.message ?? "Import failed. Try again."); return; }
    router.push(`/app/documents/${j.data!.documentId}`);
  }
  return (
    <section className="card mb-6 flex flex-col gap-3 p-5 sm:flex-row sm:items-center">
      <div className="grid size-11 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-600"><Sparkles className="size-5" /></div>
      <div className="flex-1">
        <h2 className="font-display text-lg font-bold">Fill your profile from your resume</h2>
        <p className="text-sm text-ink-2">Upload a PDF resume or CV. AI proposes education, work, skills and contact details — you approve each one before it's saved.</p>
        {err && <p className="mt-1 text-sm text-danger-500" role="alert">{err}</p>}
        {!enabled && <p className="mt-1 text-xs text-ink-3">AI import isn't switched on for this server yet.</p>}
      </div>
      <input ref={input} type="file" accept="application/pdf" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }} />
      <button type="button" className="cta inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm disabled:opacity-60" disabled={busy || !enabled} onClick={() => input.current?.click()}>
        <Upload className="size-4" />{busy ? "Reading your resume…" : "Import resume (PDF)"}
      </button>
    </section>
  );
}
