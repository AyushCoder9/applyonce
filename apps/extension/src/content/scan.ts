/**
 * Reads a page the way a person does: every visible control, the text that labels it,
 * and the section it sits in — across open shadow roots too. Frames are covered by the
 * content script running in every frame (`all_frames`).
 */
import { matchField, type FieldDescriptor, type FieldMatch } from "@applyonce/schema/field-match";
import type { SelectOption } from "../lib/select-match";

export type Kind = "text" | "textarea" | "select" | "radio" | "checkbox" | "date" | "month" | "file" | "editable";

export interface ScannedField {
  ref: string;
  el: HTMLElement;
  group?: HTMLInputElement[];
  kind: Kind;
  desc: FieldDescriptor;
  options?: SelectOption[];
  maxLength?: number;
  match: FieldMatch | null;
  /** Free-text / choice question with no profile key — candidate for saved answers or AI. */
  question: boolean;
  /** Raw text around the field (help text, limits) — used for upload rules and date formats. */
  hint: string;
}

const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "password", "search", "range", "color"]);
const clean = (s?: string | null) => (s ?? "").replace(/[ \s]+/g, " ").replace(/\s*\*\s*$/, "").replace(/^\s*\*\s*/, "").trim().slice(0, 300);

function* roots(root: Document | ShadowRoot): Generator<Document | ShadowRoot> {
  yield root;
  for (const el of root.querySelectorAll("*")) if (el.shadowRoot) yield* roots(el.shadowRoot);
}

export function visible(el: HTMLElement): boolean {
  if ((el as HTMLInputElement).disabled || el.getAttribute("aria-hidden") === "true") return false;
  if (el instanceof HTMLInputElement && el.type === "file") return true; // file inputs are often visually hidden behind a styled button
  if (!el.getClientRects().length) return false;
  const st = getComputedStyle(el);
  return st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05;
}

/** Text of a node without the text of form controls/options inside it. */
function ownText(node: Element | null): string {
  if (!node) return "";
  const c = node.cloneNode(true) as Element;
  c.querySelectorAll("input,select,textarea,option,button,script,style,[aria-hidden=true]").forEach((x) => x.remove());
  return clean(c.textContent);
}

const rootOf = (el: Element) => el.getRootNode() as Document | ShadowRoot;

export function labelFor(el: HTMLElement): string {
  const root = rootOf(el);
  const byIds = (ids: string | null) => (ids ?? "").split(/\s+/).map((id) => id && root.getElementById?.(id)).filter(Boolean).map((n) => ownText(n as Element)).join(" ");
  const fromLabelledBy = byIds(el.getAttribute("aria-labelledby"));
  if (fromLabelledBy) return fromLabelledBy;
  const labels = (el as HTMLInputElement).labels;
  if (labels?.length) { const t = [...labels].map(ownText).filter(Boolean).join(" "); if (t) return t; }
  const aria = clean(el.getAttribute("aria-label"));
  if (aria) return aria;
  const wrap = el.closest("label");
  if (wrap) { const t = ownText(wrap); if (t) return t; }
  // table layouts: <td>Label</td><td><input></td>
  const cell = el.closest("td,th");
  if (cell?.previousElementSibling) { const t = ownText(cell.previousElementSibling); if (t && t.length < 120) return t; }
  // div layouts: nearest container that holds this control and a short piece of text
  let node: Element | null = el.parentElement;
  for (let i = 0; node && i < 4; i++, node = node.parentElement) {
    if (node.querySelectorAll("input:not([type=hidden]),select,textarea").length > 2) break;
    const t = ownText(node);
    if (t && t.length < 120) return t;
  }
  const prev = el.previousElementSibling;
  if (prev) { const t = ownText(prev); if (t && t.length < 120) return t; }
  return clean(el.getAttribute("placeholder")) || clean(el.getAttribute("title"));
}

/** Section heading: fieldset legend, else the nearest heading-like element above the field. */
export function contextFor(el: Element): string {
  const legend = el.closest("fieldset")?.querySelector("legend");
  if (legend) return ownText(legend);
  let node: Element | null = el;
  for (let depth = 0; node && depth < 8; depth++, node = node.parentElement) {
    let sib = node.previousElementSibling;
    for (let i = 0; sib && i < 4; i++, sib = sib.previousElementSibling) {
      if (/^(H[1-6]|LEGEND)$/.test(sib.tagName) || sib.getAttribute("role") === "heading") return ownText(sib).slice(0, 120);
      const h = sib.querySelector?.("h1,h2,h3,h4,h5,h6,legend,[role=heading]");
      if (h && sib.querySelectorAll("input,select,textarea").length === 0) return ownText(h).slice(0, 120);
    }
  }
  return "";
}

let counter = 0;
// Refs live in a WeakMap, not a DOM attribute: writing attributes into the page before it
// hydrates makes React/Vue sites throw hydration-mismatch errors.
const refs = new WeakMap<HTMLElement, string>();
const refOf = (el: HTMLElement) => { let r = refs.get(el); if (!r) { r = `f${(++counter).toString(36)}`; refs.set(el, r); } return r; };

function kindOf(el: HTMLElement): Kind | null {
  if (el instanceof HTMLSelectElement) return "select";
  if (el instanceof HTMLTextAreaElement) return "textarea";
  if (el instanceof HTMLInputElement) {
    const t = (el.type || "text").toLowerCase();
    if (SKIP_TYPES.has(t)) return null;
    if (t === "radio" || t === "checkbox" || t === "file" || t === "date" || t === "month") return t;
    return "text";
  }
  if (el.isContentEditable || el.getAttribute("role") === "textbox") return "editable";
  return null;
}

function optionLabel(input: HTMLInputElement): string {
  return clean(input.labels?.[0] ? ownText(input.labels[0]) : input.closest("label") ? ownText(input.closest("label")) : input.getAttribute("aria-label") || input.nextSibling?.textContent || input.value);
}

const QUESTION = /\?\s*$|^(why|what|how|describe|tell|explain|briefly|share|list|mention|do you|are you|have you|will you|would you|can you|please (describe|explain|share))\b/i;

export function scanPage(): ScannedField[] {
  const out: ScannedField[] = [];
  const seenGroups = new Set<string>();
  for (const root of roots(document)) {
    for (const el of root.querySelectorAll<HTMLElement>("input,select,textarea,[contenteditable=''],[contenteditable='true'],[role=textbox]")) {
      if (el.closest("#applyonce-ui-host")) continue;
      const kind = kindOf(el);
      if (!kind || !visible(el)) continue;
      if ((el as HTMLInputElement).readOnly && kind !== "file" && kind !== "date") continue;
      const input = el as HTMLInputElement;
      let group: HTMLInputElement[] | undefined;
      let label = labelFor(el);
      let options: SelectOption[] | undefined;
      if (kind === "radio") {
        const key = `${input.form?.id ?? ""}|${input.name}`;
        if (!input.name || seenGroups.has(key)) { if (input.name) continue; }
        seenGroups.add(key);
        group = input.name ? [...root.querySelectorAll<HTMLInputElement>(`input[type=radio][name="${CSS.escape(input.name)}"]`)].filter((r) => !r.disabled) : [input];
        options = group.map((r) => ({ value: r.value, label: optionLabel(r) }));
        // the question for a radio group is the group's container text, not one option's label
        const container = el.closest("fieldset,[role=radiogroup],.form-group,.field,tr") ?? el.parentElement?.parentElement ?? null;
        const legend = container?.querySelector("legend,[role=heading]");
        label = clean(legend ? ownText(legend) : container ? ownText(container).replace(options.map((o) => o.label).join(" "), "") : label) || label;
      }
      if (el instanceof HTMLSelectElement) options = [...el.options].filter((o) => o.value !== "" || o.text.trim()).map((o) => ({ value: o.value, label: clean(o.label || o.text) }));
      const desc: FieldDescriptor = {
        label, name: el.getAttribute("name"), id: el.id, placeholder: el.getAttribute("placeholder"),
        autocomplete: el.getAttribute("autocomplete"), type: kind === "text" ? (input.type || "text") : kind === "editable" ? "textarea" : kind, context: contextFor(el),
      };
      const match = matchField(desc);
      const helpId = el.getAttribute("aria-describedby");
      const help = helpId ? helpId.split(/\s+/).map((id) => ownText(rootOf(el).getElementById?.(id) ?? null)).join(" ") : "";
      const hint = [label, desc.placeholder, input.pattern, help, el.parentElement ? ownText(el.parentElement).slice(0, 300) : ""].filter(Boolean).join(" ");
      const maxLength = (input.maxLength ?? -1) > 0 ? input.maxLength : undefined;
      const question = !match && kind !== "file" && (kind === "textarea" || kind === "editable" || QUESTION.test(label) || label.length > 60 || ((kind === "radio" || kind === "select") && !!label));
      out.push({ ref: refOf(el), el, group, kind, desc, options, maxLength, match, question, hint });
    }
  }
  return out;
}

/** Visible text of the main content, for AI context (job description, programme name …). */
export function pageText(limit = 4000): string {
  const main = document.querySelector("main,[role=main],article,#content,.content") ?? document.body;
  return ((main as HTMLElement).innerText ?? main.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, limit);
}
