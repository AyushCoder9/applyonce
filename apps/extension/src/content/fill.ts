/**
 * Content script (every frame). One click fills the page:
 *   1. scan every visible control and match it locally (recipes for known portals, then
 *      the universal matcher shared with the server),
 *   2. ask the AI mapper about leftover short fields (labels only, never values),
 *   3. fetch the values once and write them with framework-safe events,
 *   4. attach documents to file inputs, resizing photos/signatures to the portal's rules,
 *   5. answer free-text questions from saved answers, then AI drafts (highlighted for review).
 * Never submits, never ticks declarations, never touches captcha/OTP/password fields.
 */
import { REGISTRY_MAP, formatDateFor } from "@applyonce/schema/field-match";
import { matchRecipe, resolveFields, RECIPES, type Recipe } from "../recipes";
import { applyTransform, pickArrayIndex } from "../lib/transforms";
import { matchOption, matchBoolOption } from "../lib/select-match";
import { parseUploadLimits, acceptsMime, fitImage } from "../lib/image";
import { sendToBackground, emptySummary, type ApiEnvelope, type FillPlan, type FillSummary, type PageStatus, type Settings, type AuthState } from "../lib/messages";
import { scanPage, pageText, type ScannedField } from "./scan";

const isTop = window === window.top;
type Undo = { el: HTMLElement; value?: string; checked?: boolean; files?: FileList | null; html?: string };
let undoStack: Undo[] = [];
let lastFields: ScannedField[] = [];
let activeRecipe: Recipe | null = null;

// ---------------------------------------------------------------- detection

function detect(): { fields: ScannedField[]; status: PageStatus } {
  const fields = scanPage();
  activeRecipe = matchRecipe(location.href, { has: (s) => { try { return !!document.querySelector(s); } catch { return false; } } }, RECIPES);
  // Known-portal recipes are exact: they override the heuristic match for their selectors.
  if (activeRecipe && activeRecipe.id !== "generic") {
    for (const rf of resolveFields(activeRecipe, { has: (s) => { try { return !!document.querySelector(s); } catch { return false; } } })) {
      const el = document.querySelector<HTMLElement>(rf.selector);
      const f = fields.find((x) => x.el === el || x.group?.includes(el as HTMLInputElement));
      if (f) { f.match = { key: rf.key, confidence: 1, via: "rule" }; f.question = false; (f as ScannedField & { transform?: string; arrayIndex?: number }).transform = rf.transform; (f as ScannedField & { arrayIndex?: number }).arrayIndex = rf.arrayIndex; }
    }
  }
  lastFields = fields;
  const matched = fields.filter((f) => f.match).length;
  return {
    fields,
    status: {
      recipeId: activeRecipe && activeRecipe.id !== "generic" ? activeRecipe.id : null, recipeName: activeRecipe?.id !== "generic" ? activeRecipe?.name : undefined,
      fieldCount: fields.length, matched, questions: fields.filter((f) => f.question).length, files: fields.filter((f) => f.kind === "file").length,
    },
  };
}

// ---------------------------------------------------------------- writing values

function remember(el: HTMLElement) {
  if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) undoStack.push({ el, checked: el.checked });
  else if (el instanceof HTMLInputElement && el.type === "file") undoStack.push({ el, files: el.files });
  else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) undoStack.push({ el, value: el.value });
  else undoStack.push({ el, html: el.innerHTML });
}

function fire(el: HTMLElement) {
  el.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
  el.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  el.dispatchEvent(new Event("blur", { bubbles: true, composed: true }));
}

/** React/Vue/Angular keep their own copy of the value; the native setter + events updates it. */
function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  el.focus({ preventScroll: true });
  if (setter) setter.call(el, value); else el.value = value;
  fire(el);
}

function setChecked(el: HTMLInputElement, checked: boolean) {
  if (el.checked === checked) return;
  el.click(); // a real click runs the page's own handlers
  if (el.checked !== checked) { el.checked = checked; fire(el); }
}

/** Turn a stored fact into the string a text-like control expects. */
function textFor(f: ScannedField, key: string, raw: unknown, label?: string): string {
  const def = REGISTRY_MAP.get(key);
  const t = (f as ScannedField & { transform?: string }).transform;
  if (t) return applyTransform(raw, t);
  if (raw == null) return "";
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  if (def?.type === "date" && typeof raw === "string") {
    if (f.kind === "date") return raw.slice(0, 10);
    if (f.kind === "month") return raw.slice(0, 7);
    return formatDateFor(raw, f.hint);
  }
  if (def?.type === "enum" && label) return label;
  if (def?.type === "phone") {
    const digits = String(raw).replace(/\D/g, "").slice(-10);
    return /\+91|country code/i.test(f.hint) && (f.maxLength ?? 99) >= 13 ? `+91${digits}` : digits;
  }
  return String(raw);
}

function writeField(f: ScannedField, key: string, raw: unknown, label?: string): boolean {
  const value = pickArrayIndex(raw, (f as ScannedField & { arrayIndex?: number }).arrayIndex);
  if (value == null || value === "") return false;
  const el = f.el;
  if (f.kind === "select" && el instanceof HTMLSelectElement) {
    const chosen = typeof value === "boolean" ? matchBoolOption(f.options ?? [], value) : matchOption(f.options ?? [], { value: String(value), label: label ?? textFor(f, key, value, label) });
    if (chosen == null) return false;
    remember(el); setNativeValue(el, chosen); return true;
  }
  if (f.kind === "radio" && f.group) {
    const chosen = typeof value === "boolean" ? matchBoolOption(f.options ?? [], value) : matchOption(f.options ?? [], { value: String(value), label: label ?? String(value) });
    const target = f.group.find((r) => r.value === chosen);
    if (!target) return false;
    remember(target); setChecked(target, true); return true;
  }
  if (f.kind === "checkbox" && el instanceof HTMLInputElement) {
    const on = typeof value === "boolean" ? value : /^(true|yes|y|1)$/i.test(String(value));
    remember(el); setChecked(el, on); return true;
  }
  if (f.kind === "editable") { remember(el); el.focus({ preventScroll: true }); el.textContent = String(value); fire(el); return true; }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    let text = textFor(f, key, value, label);
    if (f.maxLength) text = text.slice(0, f.maxLength);
    if (!text) return false;
    remember(el); setNativeValue(el, text); return true;
  }
  return false;
}

function writeAnswer(f: ScannedField, answer: string): boolean {
  if (f.kind === "select" || f.kind === "radio") {
    const chosen = matchOption(f.options ?? [], { value: answer, label: answer });
    if (chosen == null) return false;
    if (f.kind === "select") { remember(f.el); setNativeValue(f.el as HTMLSelectElement, chosen); return true; }
    const target = f.group?.find((r) => r.value === chosen);
    if (!target) return false;
    remember(target); setChecked(target, true); return true;
  }
  if (f.kind === "editable") { remember(f.el); f.el.textContent = answer; fire(f.el); return true; }
  if (f.el instanceof HTMLInputElement || f.el instanceof HTMLTextAreaElement) {
    if (f.el.value.trim()) return false; // never overwrite what the user typed
    remember(f.el); setNativeValue(f.el, f.maxLength ? answer.slice(0, f.maxLength) : answer); return true;
  }
  return false;
}

async function attachFile(f: ScannedField, documentId: string): Promise<boolean> {
  const input = f.el as HTMLInputElement;
  if (input.files?.length) return false; // user already picked one
  const res = await sendToBackground<ApiEnvelope<{ name: string; mime: string; b64: string }>>({ type: "APPLYONCE_DOC_CONTENT", documentId });
  if (!res.ok) return false;
  const bytes = Uint8Array.from(atob(res.data.b64), (c) => c.charCodeAt(0));
  let blob = new Blob([bytes], { type: res.data.mime });
  let name = res.data.name;
  const limits = parseUploadLimits(f.hint, input.accept);
  const isImage = blob.type.startsWith("image/");
  if (isImage && (!acceptsMime(limits, blob.type) || (limits.maxBytes && blob.size > limits.maxBytes) || limits.width)) {
    if (!acceptsMime(limits, "image/jpeg")) return false;
    blob = await fitImage(blob, limits);
    name = name.replace(/\.\w+$/, "") + ".jpg";
  } else if (!acceptsMime(limits, blob.type)) return false; // e.g. PDF where only images are allowed
  const dt = new DataTransfer();
  dt.items.add(new File([blob], name, { type: blob.type }));
  remember(input);
  input.files = dt.files;
  fire(input);
  return true;
}

// ---------------------------------------------------------------- the fill run

const humanLabel = (f: ScannedField) => (f.desc.label || f.desc.placeholder || f.desc.name || "Unnamed field").slice(0, 80);

async function fill(opts: { stepUp?: string } = {}): Promise<FillSummary> {
  const summary = emptySummary();
  try {
    const auth = await sendToBackground<ApiEnvelope<AuthState>>({ type: "APPLYONCE_AUTH_STATUS" });
    if (!auth.ok || !auth.data.connected) { summary.error = "Connect ApplyOnce first — click the extension icon."; if (isTop) showPanel(summary); return summary; }
    const settingsRes = await sendToBackground<ApiEnvelope<Settings>>({ type: "APPLYONCE_GET_SETTINGS" });
    const settings = settingsRes.ok ? settingsRes.data : { ai: true, button: true, attach: true };
    const { fields } = detect();
    if (!fields.length) return summary;
    undoStack = [];

    // 2. AI mapping for short unmatched fields (labels only)
    const unknown = fields.filter((f) => !f.match && !f.question && f.desc.label && f.kind !== "checkbox");
    if (settings.ai && unknown.length) {
      const res = await sendToBackground<ApiEnvelope<{ matches: Record<string, string> }>>({ type: "APPLYONCE_MATCH", fields: unknown.slice(0, 80).map((f) => ({ ref: f.ref, label: f.desc.label!, type: f.desc.type ?? f.kind, options: f.options?.map((o) => o.label).slice(0, 30), context: f.desc.context ?? undefined })) });
      if (res.ok) for (const f of unknown) { const key = res.data.matches[f.ref]; if (key) f.match = { key, confidence: 0.7, via: "label" }; }
    }

    // 3. values
    const matched = fields.filter((f) => f.match);
    const keys = [...new Set(matched.map((f) => f.match!.key))];
    let plan: FillPlan | null = null;
    if (keys.length) {
      const res = await sendToBackground<ApiEnvelope<FillPlan>>({ type: "APPLYONCE_FILL_PLAN", keys, stepUp: opts.stepUp });
      if (!res.ok) { summary.error = res.error.message; if (isTop) showPanel(summary); return summary; }
      plan = res.data;
      summary.locked = plan.locked.length;
    }
    const filledKeys = new Set<string>();
    for (const f of matched) {
      const key = f.match!.key;
      if (f.kind === "file") continue;
      // repeated keys (e.g. "confirm email") are fine; a filled value the user already typed is not overwritten
      const current = (f.el as HTMLInputElement).value;
      if (f.kind === "text" && current && current.trim() && !filledKeys.has(key)) { /* user content wins */ continue; }
      const v = plan?.values[key];
      if (v && writeField(f, key, v.value, plan?.labels[key])) { mark(f.el, f.match!.via === "label" ? "ai" : "profile"); summary.filled++; filledKeys.add(key); }
      else if (f.kind !== "checkbox") summary.needsYou.push(humanLabel(f));
    }

    // 4. documents
    if (settings.attach && plan) {
      for (const f of matched.filter((x) => x.kind === "file")) {
        const doc = plan.files[f.match!.key];
        if (doc && await attachFile(f, doc.id).catch(() => false)) { mark(f.el.closest("label,div") as HTMLElement ?? f.el, "profile"); summary.files++; }
        else summary.needsYou.push(humanLabel(f));
      }
    }
    for (const f of fields.filter((x) => x.kind === "file" && !x.match)) summary.needsYou.push(humanLabel(f));

    // 5. questions: saved answers, then AI drafts
    const questions = fields.filter((f) => f.question && !(f.el as HTMLInputElement).value?.trim?.());
    if (questions.length) {
      const res = await sendToBackground<ApiEnvelope<{ answers: Record<string, { answer: string; source: "saved" | "ai" }> }>>({
        type: "APPLYONCE_ANSWERS", useAi: settings.ai,
        page: { title: document.title, url: location.href, text: pageText() },
        questions: questions.slice(0, 40).map((f) => ({ ref: f.ref, question: f.desc.label || f.desc.placeholder || "", type: f.kind, options: f.options?.map((o) => o.label), maxLength: f.maxLength })).filter((q) => q.question.length > 1),
      });
      for (const f of questions) {
        const a = res.ok ? res.data.answers[f.ref] : undefined;
        if (a && writeAnswer(f, a.answer)) { mark(f.el, a.source === "ai" ? "ai" : "profile"); if (a.source === "ai") summary.ai++; else summary.saved++; }
        else summary.needsYou.push(humanLabel(f));
      }
    }

    summary.needsYou = [...new Set(summary.needsYou)].slice(0, 25);
    if (isTop && summary.filled + summary.files + summary.ai + summary.saved > 0) {
      void sendToBackground({ type: "APPLYONCE_CREATE_APPLICATION", recipe: activeRecipe?.id ?? "generic", status: "draft", portalUrl: location.origin + location.pathname, title: (document.title || location.hostname).slice(0, 150), orgName: location.hostname.replace(/^www\./, "").slice(0, 150) }).catch(() => {});
      startCaptureWatch();
    }
  } catch (e) {
    summary.error = (e as Error).message || "Something went wrong";
  }
  if (isTop) showPanel(summary);
  return summary;
}

// ---------------------------------------------------------------- page UI (isolated in a shadow root)

const STYLE = `
  :host { all: initial; }
  .panel, .pill { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; font: 500 13px/1.45 system-ui, -apple-system, Segoe UI, sans-serif; color: #fff; background: #14141f; border-radius: 14px; box-shadow: 0 14px 36px rgba(0,0,0,.3); }
  .pill { display: flex; align-items: center; gap: 8px; padding: 8px 10px 8px 14px; cursor: pointer; border: 0; }
  .pill b { background: #ff6b2c; border-radius: 999px; padding: 6px 12px; font-weight: 700; }
  .pill .x { color: #94a3b8; padding: 0 4px; font-size: 16px; }
  .panel { width: 300px; max-height: 60vh; overflow: auto; padding: 14px; }
  h3 { margin: 0 0 6px; font-size: 14px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; margin: 6px 0; }
  .chip { border-radius: 999px; padding: 2px 9px; font-size: 12px; background: #262636; }
  .chip.p { background: rgba(255,107,44,.2); color: #ffb08a; } .chip.a { background: rgba(139,92,246,.25); color: #d8c8ff; }
  ul { margin: 6px 0 0; padding-left: 18px; color: #cbd5e1; font-size: 12px; }
  li { cursor: pointer; } li:hover { color: #fff; text-decoration: underline; }
  .err { color: #fca5a5; }
  .btns { display: flex; gap: 6px; margin-top: 10px; flex-wrap: wrap; }
  button.b { font: 600 12px system-ui; border: 0; border-radius: 999px; padding: 7px 12px; cursor: pointer; background: #ff6b2c; color: #fff; }
  button.s { background: #262636; color: #e2e8f0; }
  .note { color: #94a3b8; font-size: 11px; margin-top: 8px; }
`;
let host: HTMLElement | null = null;
function ui(): ShadowRoot {
  if (!host || !host.isConnected) {
    host = document.createElement("div"); host.id = "applyonce-ui-host";
    host.attachShadow({ mode: "open" }).innerHTML = `<style>${STYLE}</style><div id="root"></div>`;
    document.documentElement.appendChild(host);
  }
  return host.shadowRoot!;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
function closeUi() { host?.remove(); host = null; }

function showPill(count: number) {
  const root = ui().getElementById("root")!;
  root.innerHTML = `<button class="pill" type="button" title="Alt+Shift+F"><span>⚡ ApplyOnce can fill ${count} field${count === 1 ? "" : "s"}</span><b>Fill</b><span class="x" title="Dismiss">×</span></button>`;
  root.querySelector(".x")!.addEventListener("click", (e) => { e.stopPropagation(); dismissed = true; closeUi(); });
  root.querySelector(".pill")!.addEventListener("click", async () => { root.querySelector("b")!.textContent = "Filling…"; await fill(); });
}

function showPanel(s: FillSummary) {
  const root = ui().getElementById("root")!;
  if (s.error) {
    root.innerHTML = `<div class="panel"><h3>ApplyOnce</h3><div class="err">${esc(s.error)}</div><div class="btns">${/upgrade|limit|quota/i.test(s.error) ? `<button class="b" data-a="upgrade">Upgrade</button>` : ""}<button class="b s" data-a="close">Close</button></div></div>`;
  } else {
    root.innerHTML = `<div class="panel"><h3>Filled ${s.filled + s.files + s.saved + s.ai} field${s.filled + s.files + s.saved + s.ai === 1 ? "" : "s"}</h3>
      <div class="row">${s.filled ? `<span class="chip p">${s.filled} from profile</span>` : ""}${s.files ? `<span class="chip p">${s.files} document${s.files === 1 ? "" : "s"}</span>` : ""}${s.saved ? `<span class="chip p">${s.saved} saved answer${s.saved === 1 ? "" : "s"}</span>` : ""}${s.ai ? `<span class="chip a">${s.ai} AI draft${s.ai === 1 ? "" : "s"} — review</span>` : ""}${s.locked ? `<span class="chip">${s.locked} locked (verify in popup)</span>` : ""}</div>
      ${s.needsYou.length ? `<div>Needs you:</div><ul>${s.needsYou.map((n, i) => `<li data-i="${i}">${esc(n)}</li>`).join("")}</ul>` : ""}
      <div class="btns"><button class="b" data-a="save" title="Save what you typed in question boxes for next time">Remember my answers</button><button class="b s" data-a="undo">Undo</button><button class="b s" data-a="close">Close</button></div>
      <div class="note">Review everything before you submit. ApplyOnce never submits for you.</div></div>`;
    root.querySelectorAll("li").forEach((li) => li.addEventListener("click", () => {
      const label = s.needsYou[Number(li.getAttribute("data-i"))];
      const f = lastFields.find((x) => humanLabel(x) === label);
      f?.el.scrollIntoView({ behavior: "smooth", block: "center" }); (f?.el as HTMLElement | undefined)?.focus({ preventScroll: true });
    }));
  }
  root.querySelectorAll<HTMLButtonElement>("button[data-a]").forEach((b) => b.addEventListener("click", async () => {
    const a = b.dataset.a;
    if (a === "close") closeUi();
    if (a === "upgrade") void sendToBackground({ type: "APPLYONCE_OPEN_APP", path: "/app/billing" });
    if (a === "undo") { undo(); closeUi(); }
    if (a === "save") {
      const items = scanPage().filter((f) => f.question && f.desc.label).map((f) => ({ question: f.desc.label!, answer: currentAnswer(f) })).filter((x) => x.answer.length > 0);
      const res = await sendToBackground<ApiEnvelope<{ saved: number }>>({ type: "APPLYONCE_SAVE_ANSWERS", items });
      b.textContent = res.ok ? `Saved ${res.data.saved}` : "Couldn't save";
    }
  }));
}

function currentAnswer(f: ScannedField): string {
  if (f.kind === "radio") return f.options?.[f.group?.findIndex((r) => r.checked) ?? -1]?.label ?? "";
  if (f.kind === "select") { const el = f.el as HTMLSelectElement; return el.value ? el.selectedOptions[0]?.label ?? el.value : ""; }
  if (f.kind === "editable") return (f.el.textContent ?? "").trim();
  return ((f.el as HTMLInputElement).value ?? "").trim();
}

function undo() {
  for (const u of undoStack.reverse()) {
    const el = u.el as HTMLInputElement;
    if (u.checked !== undefined) { el.checked = u.checked; fire(el); }
    else if (u.files !== undefined) { const dt = new DataTransfer(); for (const f of u.files ? [...u.files] : []) dt.items.add(f); el.files = dt.files; fire(el); }
    else if (u.html !== undefined) { el.innerHTML = u.html; fire(el); }
    else if (u.value !== undefined) setNativeValue(el, u.value);
    el.classList?.remove("applyonce-filled", "applyonce-ai");
  }
  undoStack = [];
}

function injectHighlightStyle() {
  if (document.getElementById("applyonce-fill-styles")) return;
  const style = document.createElement("style");
  style.id = "applyonce-fill-styles";
  style.textContent = `.applyonce-filled{outline:2px solid rgba(255,107,44,.75)!important;outline-offset:1px;background-color:rgba(255,138,76,.08)!important}.applyonce-ai{outline:2px dashed rgba(139,92,246,.9)!important;outline-offset:1px;background-color:rgba(139,92,246,.07)!important}`;
  (document.head ?? document.documentElement).appendChild(style);
}
function mark(el: HTMLElement, kind: "profile" | "ai") {
  injectHighlightStyle();
  el.classList.add(kind === "ai" ? "applyonce-ai" : "applyonce-filled");
  el.addEventListener("input", (e) => { if (e.isTrusted) el.classList.remove("applyonce-ai", "applyonce-filled"); }, { once: true });
}

// ---------------------------------------------------------------- confirmation-number capture (known portals)

let captureObserver: MutationObserver | null = null;
function startCaptureWatch() {
  const cap = activeRecipe?.capture;
  if (!cap || captureObserver) return;
  const re = new RegExp(cap.regex);
  const check = () => {
    const m = re.exec(document.querySelector(cap.selector)?.textContent ?? "");
    if (!m) return;
    captureObserver?.disconnect();
    void sendToBackground({ type: "APPLYONCE_CREATE_APPLICATION", recipe: activeRecipe!.id, status: "submitted", externalRef: m[0], portalUrl: location.origin + location.pathname, title: activeRecipe!.name, orgName: activeRecipe!.name.split(" — ")[0] ?? activeRecipe!.name, kind: "exam" }).catch(() => {});
  };
  captureObserver = new MutationObserver(check);
  captureObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
  check();
}

// ---------------------------------------------------------------- wiring

(globalThis as unknown as { __applyonce: unknown }).__applyonce = {
  fill: (a?: { stepUp?: string } | null) => fill(a ?? {}),
  status: () => detect().status,
};

let dismissed = false;
let pillTimer: number | undefined;
async function maybeShowPill() {
  if (!isTop || dismissed || document.getElementById("applyonce-ui-host")?.shadowRoot?.querySelector(".panel")) return;
  const { status } = detect();
  if (status.matched < 3) { if (host?.shadowRoot?.querySelector(".pill")) closeUi(); return; }
  try {
    const [auth, settings] = await Promise.all([
      sendToBackground<ApiEnvelope<AuthState>>({ type: "APPLYONCE_AUTH_STATUS" }),
      sendToBackground<ApiEnvelope<Settings>>({ type: "APPLYONCE_GET_SETTINGS" }),
    ]);
    if (!auth.ok || !auth.data.connected || (auth.data.apiBase && location.origin === auth.data.apiBase)) return;
    if (settings.ok && !settings.data.button) return;
    showPill(status.matched);
  } catch { /* extension reloaded; ignore */ }
}

if (isTop) {
  const boot = () => { void maybeShowPill(); new MutationObserver(() => { clearTimeout(pillTimer); pillTimer = window.setTimeout(maybeShowPill, 900); }).observe(document.body, { childList: true, subtree: true }); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
}
