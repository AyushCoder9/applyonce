/** Message protocol shared by background / content scripts / popup. Plain runtime.sendMessage, no framework. */

export interface FillValue { value: unknown; source: string; verifiedBy: string | null }
export interface FileRef { id: string; title: string; mime: string }

export interface Profile { id: string; displayName: string; kind: string }
export interface AuthState {
  connected: boolean;
  apiBase?: string;
  user?: { name: string };
  profiles?: Profile[];
  activeProfileId?: string | null;
  expiresAt?: string;
}

export interface Settings { ai: boolean; button: boolean; attach: boolean }
export const DEFAULT_SETTINGS: Settings = { ai: true, button: true, attach: true };

export interface FillPlan { profile: Profile; values: Record<string, FillValue>; labels: Record<string, string>; files: Record<string, FileRef>; missing: string[]; locked: string[] }
export interface MeInfo { name: string; plan: string; planName: string; limits: Record<string, number>; used: Record<string, number>; ai: boolean }

export type BackgroundRequest =
  | { type: "APPLYONCE_SET_TOKEN"; token: string; expiresAt: string; apiBase: string; user: { name: string }; profiles: Profile[] }
  | { type: "APPLYONCE_DISCONNECT" }
  | { type: "APPLYONCE_AUTH_STATUS" }
  | { type: "APPLYONCE_SET_ACTIVE_PROFILE"; profileId: string }
  | { type: "APPLYONCE_GET_SETTINGS" }
  | { type: "APPLYONCE_SET_SETTINGS"; settings: Partial<Settings> }
  | { type: "APPLYONCE_ME" }
  | { type: "APPLYONCE_FILL_PLAN"; keys: string[]; stepUp?: string }
  | { type: "APPLYONCE_MATCH"; fields: { ref: string; label: string; type: string; options?: string[]; context?: string }[] }
  | { type: "APPLYONCE_ANSWERS"; questions: { ref: string; question: string; type: string; options?: string[]; maxLength?: number }[]; page: { title: string; url: string; text: string }; useAi: boolean }
  | { type: "APPLYONCE_SAVE_ANSWERS"; items: { question: string; answer: string }[] }
  | { type: "APPLYONCE_DOC_CONTENT"; documentId: string }
  | { type: "APPLYONCE_DOCUMENTS" }
  | { type: "APPLYONCE_CREATE_APPLICATION"; recipe: string; externalRef?: string; portalUrl?: string; title: string; orgName: string; kind?: string; status?: "draft" | "submitted" }
  | { type: "APPLYONCE_FILL_TAB"; tabId: number; stepUp?: string }
  | { type: "APPLYONCE_STATUS_TAB"; tabId: number }
  | { type: "APPLYONCE_OPEN_APP"; path: string };

export type ApiEnvelope<T> = { ok: true; data: T } | { ok: false; error: { code: string; message: string; fields?: Record<string, string> } };

/** What one frame found on its page. */
export interface PageStatus { recipeId: string | null; recipeName?: string; fieldCount: number; matched: number; questions: number; files: number }

/** What one frame did. */
export interface FillSummary {
  filled: number;
  ai: number;
  saved: number;
  files: number;
  locked: number;
  needsYou: string[];
  error?: string;
}

/** Promise wrapper around chrome.runtime.sendMessage — background always replies with `sendResponse(...)`. */
export function sendToBackground<T>(msg: BackgroundRequest): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, (response: T) => {
      if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
      resolve(response);
    });
  });
}

export function emptySummary(): FillSummary { return { filled: 0, ai: 0, saved: 0, files: 0, locked: 0, needsYou: [] }; }

export function mergeSummaries(list: (FillSummary | null | undefined)[]): FillSummary {
  const s = emptySummary();
  for (const x of list) {
    if (!x) continue;
    s.filled += x.filled; s.ai += x.ai; s.saved += x.saved; s.files += x.files; s.locked += x.locked; s.needsYou.push(...x.needsYou);
    if (x.error && !s.error) s.error = x.error;
  }
  return s;
}
