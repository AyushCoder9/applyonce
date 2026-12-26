"use client";
import { useState } from "react";
import { Sparkles, Trash2, Plus } from "lucide-react";
import { api } from "@/components/vault/i18n";

export interface SavedAnswer { id: string; question: string; answer: string; source: string; useCount: number; updatedAt: string }

export function AnswersClient({ initial }: { initial: SavedAnswer[] }) {
  const [rows, setRows] = useState(initial);
  const [q, setQ] = useState(""); const [a, setA] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const refresh = async () => setRows(await api<SavedAnswer[]>("/answers"));
  return (
    <div className="grid gap-4">
      <form className="card grid gap-3 p-5" onSubmit={async (e) => { e.preventDefault(); try { await api("/answers", { method: "POST", json: { question: q, answer: a } }); setQ(""); setA(""); setMsg("Saved."); await refresh(); } catch (err) { setMsg((err as Error).message); } }}>
        <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Plus className="size-5 text-brand-600" />Add an answer you reuse</h2>
        <label className="grid gap-1 text-sm font-medium">Question<input className="rounded-md border border-line bg-surface px-3 py-2" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Why do you want to join this programme?" minLength={3} maxLength={500} required /></label>
        <label className="grid gap-1 text-sm font-medium">Your answer<textarea className="min-h-24 rounded-md border border-line bg-surface px-3 py-2" value={a} onChange={(e) => setA(e.target.value)} maxLength={5000} required /></label>
        <div className="flex items-center gap-3"><button className="cta px-4 py-2 text-sm">Save answer</button>{msg && <span className="text-sm text-ink-2" role="status">{msg}</span>}</div>
      </form>
      {rows.length === 0 ? (
        <div className="card p-8 text-center text-ink-2">No saved answers yet. When you click <b>Remember my answers</b> on a form, or AI drafts one, it appears here and is reused on the next portal.</div>
      ) : (
        <ul className="grid gap-3">{rows.map((r) => <AnswerRow key={r.id} row={r} onChange={refresh} />)}</ul>
      )}
    </div>
  );
}

function AnswerRow({ row, onChange }: { row: SavedAnswer; onChange: () => Promise<void> }) {
  const [text, setText] = useState(row.answer);
  const [busy, setBusy] = useState(false);
  const dirty = text.trim() !== row.answer;
  return (
    <li className="card grid gap-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="font-medium">{row.question}</div>
        <div className="flex shrink-0 items-center gap-2 text-xs text-ink-3">
          {row.source === "ai" && <span className="inline-flex items-center gap-1 rounded-pill bg-violet-50 px-2 py-0.5 font-semibold text-violet-700"><Sparkles className="size-3" />AI draft</span>}
          <span>used {row.useCount}×</span>
        </div>
      </div>
      <textarea className="min-h-20 rounded-md border border-line bg-surface px-3 py-2 text-sm" value={text} onChange={(e) => setText(e.target.value)} aria-label={`Answer to: ${row.question}`} />
      <div className="flex gap-2">
        <button type="button" disabled={!dirty || busy} className="cta px-3 py-1.5 text-sm disabled:opacity-50" onClick={async () => { setBusy(true); await api(`/answers/${row.id}`, { method: "PATCH", json: { answer: text } }); await onChange(); setBusy(false); }}>Save</button>
        <button type="button" disabled={busy} className="inline-flex items-center gap-1 rounded-pill px-3 py-1.5 text-sm text-danger-500 hover:bg-danger-50" onClick={async () => { if (!confirm("Delete this saved answer?")) return; setBusy(true); await api(`/answers/${row.id}`, { method: "DELETE" }); await onChange(); }}><Trash2 className="size-4" />Delete</button>
      </div>
    </li>
  );
}
