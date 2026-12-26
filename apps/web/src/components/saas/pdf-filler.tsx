"use client";
import { useState } from "react";
import { FileText, Lock, Sparkles, Download } from "lucide-react";

type Field = { name: string; label: string; type: string; options?: string[]; key: string | null; via?: string; value: string; locked: boolean };

/** Upload a fillable PDF → review proposed values → download the filled copy. The file is never stored. */
export function PdfFiller() {
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<Field[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [flatten, setFlatten] = useState(false);
  const [busy, setBusy] = useState<"analyze" | "fill" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function analyze(f: File) {
    setFile(f); setFields(null); setMsg(null); setBusy("analyze");
    const fd = new FormData(); fd.set("file", f);
    const r = await fetch("/api/v1/pdf/analyze", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({})) as { ok?: boolean; data?: { fields: Field[]; fillable: boolean }; error?: { message?: string } };
    setBusy(null);
    if (!r.ok || !j.ok) { setMsg(j.error?.message ?? "Couldn't read that PDF."); return; }
    if (!j.data!.fillable) { setMsg("This PDF has no fillable fields (it's a flat/scanned form). Print it, or ask the institution for the fillable version."); return; }
    setFields(j.data!.fields);
    setValues(Object.fromEntries(j.data!.fields.map((x) => [x.name, x.value])));
  }

  async function fill() {
    if (!file) return;
    setBusy("fill"); setMsg(null);
    const fd = new FormData(); fd.set("file", file); fd.set("values", JSON.stringify(values)); fd.set("flatten", flatten ? "1" : "0");
    const r = await fetch("/api/v1/pdf/fill", { method: "POST", body: fd });
    setBusy(null);
    if (!r.ok) { const j = await r.json().catch(() => ({})) as { error?: { message?: string } }; setMsg(j.error?.message ?? "Fill failed."); return; }
    const blob = await r.blob();
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file.name.replace(/\.pdf$/i, "") + "-filled.pdf"; a.click();
    setMsg(`Done — ${r.headers.get("x-filled")} fields filled${Number(r.headers.get("x-skipped")) ? `, ${r.headers.get("x-skipped")} couldn't be set` : ""}. Check it before you submit.`);
  }

  const matched = fields?.filter((f) => f.value).length ?? 0;
  return (
    <div className="grid gap-4">
      <label className="card flex cursor-pointer flex-col items-center gap-2 border-dashed p-8 text-center hover:bg-surface-2">
        <FileText className="size-8 text-brand-600" />
        <span className="font-semibold">{file ? file.name : "Choose a fillable PDF form"}</span>
        <span className="text-sm text-ink-2">Scholarship, admission, bank or KYC forms with typeable boxes · up to 4 MB · not stored</span>
        <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void analyze(f); e.target.value = ""; }} />
      </label>
      {busy === "analyze" && <p className="text-ink-2" role="status">Reading the form…</p>}
      {msg && <p className="rounded-md bg-surface-2 p-3 text-sm" role="status">{msg}</p>}
      {fields && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
            <div className="font-semibold">{fields.length} fields · {matched} filled from your profile</div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={flatten} onChange={(e) => setFlatten(e.target.checked)} />Lock fields (flatten)</label>
              <button type="button" className="cta inline-flex items-center gap-2 px-4 py-2 text-sm disabled:opacity-60" disabled={busy === "fill"} onClick={fill}><Download className="size-4" />{busy === "fill" ? "Filling…" : "Download filled PDF"}</button>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {fields.map((f) => (
              <li key={f.name} className="grid gap-1 p-3 sm:grid-cols-[1fr_1.3fr] sm:items-center sm:gap-4">
                <div className="text-sm"><div className="font-medium">{f.label || f.name}</div>
                  <div className="flex items-center gap-1 text-xs text-ink-3">{f.locked ? <><Lock className="size-3" />Sensitive — confirm with OTP in your profile first</> : f.via === "ai" ? <><Sparkles className="size-3 text-violet-600" />Matched by AI</> : f.key ? "From your profile" : "Not in your profile"}</div></div>
                {f.options?.length ? (
                  <select className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} aria-label={f.label}>
                    <option value="">—</option>{f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ) : f.type === "checkbox" ? (
                  <select className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" value={values[f.name] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} aria-label={f.label}><option value="">Leave</option><option value="Yes">Tick</option><option value="No">Untick</option></select>
                ) : (
                  <input className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" value={values[f.name] ?? ""} maxLength={f.type === "text" ? 5000 : undefined} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))} aria-label={f.label} />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
