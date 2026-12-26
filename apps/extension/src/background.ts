/**
 * Background service worker: the ONLY place the extension token lives, and the only
 * place that ever calls the ApplyOnce API. Content scripts and the popup ask for data
 * through messages; the token never crosses into a page context.
 */
import { DEFAULT_SETTINGS, mergeSummaries, type AuthState, type BackgroundRequest, type ApiEnvelope, type FillSummary, type PageStatus, type Profile, type Settings } from "./lib/messages";

declare const __APP_ORIGINS__: string[];
const APP_ORIGINS: string[] = __APP_ORIGINS__;
const STORAGE_KEY = "applyonce";
const SETTINGS_KEY = "applyonce_settings";

interface StoredAuth { token: string; expiresAt: string; apiBase: string; user: { name: string }; profiles: Profile[]; activeProfileId: string | null }

const getStoredAuth = async () => ((await chrome.storage.local.get(STORAGE_KEY))[STORAGE_KEY] as StoredAuth | undefined) ?? null;
async function setStoredAuth(auth: StoredAuth | null) {
  if (auth) await chrome.storage.local.set({ [STORAGE_KEY]: auth }); else await chrome.storage.local.remove(STORAGE_KEY);
}
const getSettings = async (): Promise<Settings> => ({ ...DEFAULT_SETTINGS, ...((await chrome.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY] as Partial<Settings> | undefined) });

function toAuthState(a: StoredAuth | null): AuthState {
  if (!a) return { connected: false };
  return { connected: true, apiBase: a.apiBase, user: a.user, profiles: a.profiles, activeProfileId: a.activeProfileId, expiresAt: a.expiresAt };
}
async function broadcastAuthChanged(state: AuthState) {
  try { await chrome.runtime.sendMessage({ type: "APPLYONCE_AUTH_CHANGED", state }); } catch { /* popup closed */ }
}

const allowedApi = (origin: string) => APP_ORIGINS.includes(origin.replace(/\/$/, ""));

/** Every authenticated call to the ApplyOnce API goes through here. */
async function apiFetch<T>(path: string, init: RequestInit = {}, raw = false): Promise<ApiEnvelope<T> | Response> {
  const auth = await getStoredAuth();
  if (!auth) return { ok: false, error: { code: "NOT_CONNECTED", message: "Connect the extension from the ApplyOnce app first." } };
  if (new Date(auth.expiresAt).getTime() < Date.now()) {
    await setStoredAuth(null);
    await broadcastAuthChanged({ connected: false });
    return { ok: false, error: { code: "EXTENSION_TOKEN_EXPIRED", message: "Your connection expired. Reconnect from the ApplyOnce app." } };
  }
  const sep = path.includes("?") ? "&" : "?";
  const url = `${auth.apiBase}${path}${auth.activeProfileId && !path.includes("profile=") ? `${sep}profile=${encodeURIComponent(auth.activeProfileId)}` : ""}`;
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${auth.token}` } });
  } catch {
    return { ok: false, error: { code: "NETWORK", message: "Can't reach ApplyOnce. Check your connection." } };
  }
  if (res.status === 401) { await setStoredAuth(null); await broadcastAuthChanged({ connected: false }); }
  if (raw && res.ok) return res;
  return (await res.json().catch(() => ({ ok: false, error: { code: "BAD_RESPONSE", message: "Unexpected response from ApplyOnce" } }))) as ApiEnvelope<T>;
}

const post = (path: string, body: unknown, method = "POST") => apiFetch(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

function toBase64(buf: ArrayBuffer) {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Run a function inside every frame of a tab (content script world). Injects the content script first if the page predates install. */
async function inFrames<T>(tabId: number, call: "fill" | "status", arg?: unknown): Promise<T[]> {
  const exec = () => chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: (c: string, a: unknown) => {
      const api = (globalThis as unknown as { __applyonce?: Record<string, (x?: unknown) => unknown> }).__applyonce;
      return api ? api[c]!(a) : "__missing__";
    },
    args: [call, arg ?? null],
  });
  let results = await exec();
  if (results.some((r) => r.result === "__missing__")) {
    const files = chrome.runtime.getManifest().content_scripts?.find((c) => c.matches?.includes("<all_urls>"))?.js ?? [];
    await chrome.scripting.executeScript({ target: { tabId, allFrames: true }, files }).catch(() => {});
    // the content-script loader imports its module asynchronously; give it a moment
    for (let i = 0; i < 10 && results.some((r) => r.result === "__missing__"); i++) {
      await new Promise((r) => setTimeout(r, 150));
      results = await exec();
    }
  }
  return results.map((r) => r.result as T).filter((r) => r && (r as unknown) !== "__missing__");
}

async function handle(msg: BackgroundRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (msg.type) {
    case "APPLYONCE_SET_TOKEN": {
      // Only our own app origin (handshake) or our own popup (pasted code) may connect, and only to an allowed API.
      const fromExtension = sender.id === chrome.runtime.id && !sender.tab;
      const fromApp = !!sender.origin && allowedApi(sender.origin);
      if ((!fromExtension && !fromApp) || !allowedApi(msg.apiBase)) return { ok: false, error: { code: "ORIGIN_NOT_ALLOWED", message: "This connection code is for a server this extension doesn't trust." } };
      const auth: StoredAuth = { token: msg.token, expiresAt: msg.expiresAt, apiBase: msg.apiBase.replace(/\/$/, ""), user: msg.user, profiles: msg.profiles, activeProfileId: msg.profiles[0]?.id ?? null };
      await setStoredAuth(auth);
      const state = toAuthState(auth);
      await broadcastAuthChanged(state);
      return { ok: true, data: state };
    }
    case "APPLYONCE_DISCONNECT":
      await setStoredAuth(null); await broadcastAuthChanged({ connected: false });
      return { ok: true, data: { connected: false } };
    case "APPLYONCE_AUTH_STATUS":
      return { ok: true, data: toAuthState(await getStoredAuth()) };
    case "APPLYONCE_SET_ACTIVE_PROFILE": {
      const auth = await getStoredAuth();
      if (!auth || !auth.profiles.some((p) => p.id === msg.profileId)) return { ok: false, error: { code: "NOT_CONNECTED", message: "Not connected" } };
      auth.activeProfileId = msg.profileId; await setStoredAuth(auth);
      return { ok: true, data: toAuthState(auth) };
    }
    case "APPLYONCE_GET_SETTINGS": return { ok: true, data: await getSettings() };
    case "APPLYONCE_SET_SETTINGS": {
      const next = { ...(await getSettings()), ...msg.settings };
      await chrome.storage.local.set({ [SETTINGS_KEY]: next });
      return { ok: true, data: next };
    }
    case "APPLYONCE_ME": return apiFetch("/api/v1/extension/me");
    case "APPLYONCE_FILL_PLAN":
      return apiFetch(`/api/v1/extension/fill-plan?keys=${encodeURIComponent(msg.keys.join(","))}`, { headers: msg.stepUp ? { "x-applyonce-step-up": msg.stepUp } : {} });
    case "APPLYONCE_MATCH": return post("/api/v1/extension/match", { fields: msg.fields });
    case "APPLYONCE_ANSWERS": return post("/api/v1/extension/answers", { questions: msg.questions, page: msg.page, useAi: msg.useAi });
    case "APPLYONCE_SAVE_ANSWERS": return post("/api/v1/extension/answers", { items: msg.items }, "PUT");
    case "APPLYONCE_DOCUMENTS": return apiFetch("/api/v1/extension/documents");
    case "APPLYONCE_DOC_CONTENT": {
      const res = await apiFetch(`/api/v1/extension/documents/${encodeURIComponent(msg.documentId)}/content`, {}, true);
      if (!(res instanceof Response)) return res;
      return { ok: true, data: { name: res.headers.get("x-filename") ?? "document", mime: res.headers.get("content-type") ?? "application/octet-stream", b64: toBase64(await res.arrayBuffer()) } };
    }
    case "APPLYONCE_CREATE_APPLICATION":
      return post("/api/v1/extension/applications", { recipe: msg.recipe, externalRef: msg.externalRef, portalUrl: msg.portalUrl, title: msg.title, orgName: msg.orgName, kind: msg.kind, status: msg.status });
    case "APPLYONCE_FILL_TAB": {
      try { return { ok: true, data: mergeSummaries(await inFrames<FillSummary>(msg.tabId, "fill", { stepUp: msg.stepUp })) }; }
      catch { return { ok: false, error: { code: "PAGE_NOT_SUPPORTED", message: "Chrome doesn't allow extensions on this page." } }; }
    }
    case "APPLYONCE_STATUS_TAB": {
      try {
        const all = await inFrames<PageStatus>(msg.tabId, "status");
        const top = all[0];
        return { ok: true, data: { recipeId: top?.recipeId ?? null, recipeName: top?.recipeName, fieldCount: all.reduce((n, s) => n + s.fieldCount, 0), matched: all.reduce((n, s) => n + s.matched, 0), questions: all.reduce((n, s) => n + s.questions, 0), files: all.reduce((n, s) => n + s.files, 0) } };
      } catch { return { ok: false, error: { code: "PAGE_NOT_SUPPORTED", message: "Chrome doesn't allow extensions on this page." } }; }
    }
    case "APPLYONCE_OPEN_APP": {
      const auth = await getStoredAuth();
      await chrome.tabs.create({ url: `${auth?.apiBase ?? APP_ORIGINS[0]}${msg.path}` });
      return { ok: true, data: null };
    }
    default:
      return { ok: false, error: { code: "UNKNOWN_MESSAGE", message: "Unhandled message type" } };
  }
}

chrome.runtime.onMessage.addListener((msg: BackgroundRequest, sender, sendResponse) => {
  handle(msg, sender).then(sendResponse, (e) => sendResponse({ ok: false, error: { code: "INTERNAL", message: String(e?.message ?? e) } }));
  return true; // keep the channel open for the async response
});

// Keyboard shortcut + right-click menu: fill the current tab without opening the popup.
async function fillActiveTab(tabId?: number) {
  if (tabId == null) return;
  const res = await handle({ type: "APPLYONCE_FILL_TAB", tabId }, { id: chrome.runtime.id } as chrome.runtime.MessageSender) as { ok: boolean; data?: FillSummary };
  const filled = res.ok ? (res.data?.filled ?? 0) + (res.data?.files ?? 0) : 0;
  await chrome.action.setBadgeBackgroundColor({ color: "#ff6b2c" });
  await chrome.action.setBadgeText({ tabId, text: filled ? String(filled) : "" });
}
chrome.commands?.onCommand.addListener(async (command) => {
  if (command !== "fill-page") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await fillActiveTab(tab?.id);
});
chrome.runtime.onInstalled.addListener((details) => {
  chrome.contextMenus?.create({ id: "applyonce-fill", title: "Fill this form with ApplyOnce", contexts: ["page", "editable"] });
  if (details.reason === "install") chrome.tabs.create({ url: `${APP_ORIGINS[0]}/app/extension/connect?installed=1` });
});
chrome.contextMenus?.onClicked.addListener((info, tab) => { if (info.menuItemId === "applyonce-fill") void fillActiveTab(tab?.id); });
