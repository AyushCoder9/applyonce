import { useEffect, useState, useCallback } from "react";
import { sendToBackground, type ApiEnvelope, type AuthState, type FillSummary, type MeInfo, type PageStatus, type Settings, DEFAULT_SETTINGS } from "../lib/messages";

declare const __APP_ORIGINS__: string[];
const APP = __APP_ORIGINS__[0]!;

export function Popup() {
  const [auth, setAuth] = useState<AuthState>({ connected: false });
  const [me, setMe] = useState<MeInfo | null>(null);
  const [tabId, setTabId] = useState<number | null>(null);
  const [status, setStatus] = useState<PageStatus | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<FillSummary | null>(null);
  const [otp, setOtp] = useState("");
  const [loading, setLoading] = useState(true);
  const [pasteCode, setPasteCode] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const a = await sendToBackground<ApiEnvelope<AuthState>>({ type: "APPLYONCE_AUTH_STATUS" });
    const state = a.ok ? a.data : { connected: false };
    setAuth(state);
    const s = await sendToBackground<ApiEnvelope<Settings>>({ type: "APPLYONCE_GET_SETTINGS" });
    if (s.ok) setSettings(s.data);
    if (state.connected) {
      const m = await sendToBackground<ApiEnvelope<MeInfo>>({ type: "APPLYONCE_ME" });
      setMe(m.ok ? m.data : null);
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id != null) {
        setTabId(tab.id);
        const st = await sendToBackground<ApiEnvelope<PageStatus>>({ type: "APPLYONCE_STATUS_TAB", tabId: tab.id });
        if (st.ok) setStatus(st.data); else setStatusError(st.error.message);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
    const onMsg = (msg: { type: string; state?: AuthState }) => { if (msg.type === "APPLYONCE_AUTH_CHANGED" && msg.state) { setAuth(msg.state); void load(); } };
    chrome.runtime.onMessage.addListener(onMsg);
    return () => chrome.runtime.onMessage.removeListener(onMsg);
  }, [load]);

  async function connectWithPastedCode() {
    setPasteError(null);
    try {
      const d = JSON.parse(atob(pasteCode.trim())) as { token?: string; expiresAt?: string; apiBase?: string; user?: { name: string }; profiles?: { id: string; displayName: string; kind: string }[] };
      if (!d.token || !d.expiresAt || !d.apiBase || !d.user || !d.profiles) throw new Error();
      const res = await sendToBackground<ApiEnvelope<AuthState>>({ type: "APPLYONCE_SET_TOKEN", token: d.token, expiresAt: d.expiresAt, apiBase: d.apiBase, user: d.user, profiles: d.profiles });
      if (!res.ok) { setPasteError(res.error.message); return; }
      setPasteCode(""); await load();
    } catch { setPasteError("Couldn't read that code. Copy it again from the connect page."); }
  }

  async function runFill(stepUp?: string) {
    if (tabId == null) return;
    setBusy(true); setResult(null);
    const res = await sendToBackground<ApiEnvelope<FillSummary>>({ type: "APPLYONCE_FILL_TAB", tabId, stepUp });
    setBusy(false);
    setResult(res.ok ? res.data : { filled: 0, ai: 0, saved: 0, files: 0, locked: 0, needsYou: [], error: res.error.message });
    const m = await sendToBackground<ApiEnvelope<MeInfo>>({ type: "APPLYONCE_ME" });
    if (m.ok) setMe(m.data);
  }

  async function toggle(k: keyof Settings) {
    const res = await sendToBackground<ApiEnvelope<Settings>>({ type: "APPLYONCE_SET_SETTINGS", settings: { [k]: !settings[k] } });
    if (res.ok) setSettings(res.data);
  }
  const open = (path: string) => sendToBackground({ type: "APPLYONCE_OPEN_APP", path });

  if (loading) return <div className="p-4 text-ink-3">Loading…</div>;

  if (!auth.connected) {
    return (
      <div className="space-y-3 p-4">
        <Header />
        <p className="text-ink-2">Fill any application form with your ApplyOnce profile — exams, scholarships, colleges, jobs.</p>
        <button className="applyonce-cta w-full py-2" onClick={() => chrome.tabs.create({ url: `${APP}/app/extension/connect` })}>Sign in & connect</button>
        <details className="applyonce-card p-3">
          <summary className="cursor-pointer text-ink-2">Have a connection code?</summary>
          <textarea className="mt-2 w-full rounded-sm border border-line px-2 py-1.5 text-xs" rows={2} placeholder="Paste connection code" value={pasteCode} onChange={(e) => setPasteCode(e.target.value)} />
          {pasteError && <p className="text-danger-500">{pasteError}</p>}
          <button className="applyonce-cta mt-2 w-full py-1.5" disabled={!pasteCode.trim()} onClick={connectWithPastedCode}>Connect</button>
        </details>
      </div>
    );
  }

  const quota = me ? Object.entries(me.limits).filter(([, l]) => l < 1_000_000).map(([k, l]) => ({ k, used: me.used[k] ?? 0, l })) : [];
  return (
    <div className="space-y-3 p-4">
      <div className="flex items-center justify-between"><Header />{me && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${me.plan === "pro" ? "bg-brand-500 text-white" : "bg-surface-2 text-ink-2"}`}>{me.planName}</span>}</div>

      <div className="applyonce-card space-y-2 p-3">
        <div className="flex items-center justify-between"><span className="text-ink-2">Filling as</span>
          {auth.profiles && auth.profiles.length > 1 ? (
            <select className="rounded-sm border border-line px-2 py-1 text-sm" value={auth.activeProfileId ?? ""} onChange={async (e) => { await sendToBackground({ type: "APPLYONCE_SET_ACTIVE_PROFILE", profileId: e.target.value }); setAuth((a) => ({ ...a, activeProfileId: e.target.value })); }}>
              {auth.profiles.map((p) => <option key={p.id} value={p.id}>{p.displayName}{p.kind === "dependent" ? " (family)" : ""}</option>)}
            </select>
          ) : <span className="font-semibold">{auth.profiles?.[0]?.displayName ?? auth.user?.name}</span>}
        </div>
      </div>

      <div className="applyonce-card space-y-2 p-3">
        {statusError ? <p className="text-ink-2">{statusError}</p> : status && status.fieldCount ? (
          <p className="text-ink-2">{status.recipeName ? <b className="text-ink">{status.recipeName} · </b> : null}{status.fieldCount} fields found · <b className="text-ink">{status.matched}</b> match your profile{status.questions ? ` · ${status.questions} questions` : ""}{status.files ? ` · ${status.files} uploads` : ""}</p>
        ) : <p className="text-ink-2">No form fields on this page yet. Open an application form and try again.</p>}
        <button className="applyonce-cta w-full py-2" disabled={busy || !status?.fieldCount} onClick={() => runFill()}>{busy ? "Filling…" : "Fill this page"}</button>
        <p className="text-center text-[11px] text-ink-3">Shortcut: Alt+Shift+F · or right-click → Fill this form</p>
        {result && (result.error
          ? <div className="space-y-2"><p className="text-danger-500">{result.error}</p>{/upgrade|limit/i.test(result.error) && <button className="applyonce-cta w-full py-1.5" onClick={() => open("/app/billing")}>Upgrade to Pro</button>}</div>
          : <p className="text-verified-700">Filled {result.filled + result.files + result.saved + result.ai}{result.ai ? ` (${result.ai} AI drafts to review)` : ""}{result.needsYou.length ? ` · ${result.needsYou.length} need you` : ""}.</p>)}
        {result && result.locked > 0 && (
          <div className="space-y-1.5">
            <p className="text-pending-700">{result.locked} sensitive field{result.locked === 1 ? "" : "s"} (PAN, income…) need a fresh OTP.</p>
            <div className="flex gap-2"><input className="flex-1 rounded-sm border border-line px-2 py-1.5" inputMode="numeric" placeholder="6-digit OTP" value={otp} maxLength={6} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} /><button className="applyonce-cta px-3" disabled={otp.length !== 6} onClick={() => runFill(otp)}>Unlock</button></div>
          </div>
        )}
      </div>

      {quota.length > 0 && (
        <div className="applyonce-card space-y-1.5 p-3">
          {quota.map((q) => <div key={q.k}><div className="flex justify-between text-[12px] text-ink-2"><span>{q.k === "ai" ? "AI answers" : q.k === "pdf" ? "PDF forms" : "Autofills"}</span><span>{q.used}/{q.l}</span></div><div className="h-1.5 rounded-full bg-surface-2"><div className="h-1.5 rounded-full bg-brand-500" style={{ width: `${Math.min(100, (q.used / q.l) * 100)}%` }} /></div></div>)}
          {me?.plan !== "pro" && <button className="text-[12px] font-semibold text-brand-600 underline" onClick={() => open("/app/billing")}>Get unlimited with Pro</button>}
        </div>
      )}

      <div className="applyonce-card space-y-1.5 p-3 text-[13px]">
        {([["ai", "Use AI for unknown fields & questions"], ["attach", "Attach documents (photo, resume…)"], ["button", "Show the Fill button on forms"]] as const).map(([k, label]) => (
          <label key={k} className="flex items-center justify-between gap-2"><span>{label}</span><input type="checkbox" checked={settings[k]} onChange={() => toggle(k)} /></label>
        ))}
        {me && !me.ai && settings.ai && <p className="text-[11px] text-ink-3">AI is not enabled on this server yet; profile matching still works.</p>}
      </div>

      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px]">
        <button className="text-brand-600 underline" onClick={() => open("/app/vault")}>Edit profile</button>
        <button className="text-brand-600 underline" onClick={() => open("/app/answers")}>Saved answers</button>
        <button className="text-brand-600 underline" onClick={() => open("/app/applications")}>Tracker</button>
        <button className="ml-auto text-ink-3 underline" onClick={async () => { await sendToBackground({ type: "APPLYONCE_DISCONNECT" }); setAuth({ connected: false }); }}>Disconnect</button>
      </div>
    </div>
  );
}

function Header() {
  return <div className="flex items-center gap-2"><img src="/icon-48.png" alt="" className="size-6 rounded-md" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} /><span className="font-bold">ApplyOnce</span></div>;
}
