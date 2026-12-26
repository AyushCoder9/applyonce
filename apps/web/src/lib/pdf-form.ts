import "server-only";
import { PDFDocument, PDFTextField, PDFCheckBox, PDFRadioGroup, PDFDropdown, PDFOptionList, PDFName, PDFString, PDFHexString, type PDFField } from "pdf-lib";
import { matchField, formatDateFor, field as fieldDef, isFactKey } from "@applyonce/schema";
import { ApiError } from "./api";

export const MAX_PDF = 4 * 1024 * 1024; // below the 4.5 MB serverless request limit

export interface PdfField { name: string; label: string; type: "text" | "checkbox" | "radio" | "select"; options?: string[]; maxLength?: number; key: string | null; via?: string }

/** Human label for an AcroForm field: its tooltip (/TU) if set, else a cleaned-up field name. */
function labelOf(f: PDFField): string {
  const tu = f.acroField.dict.get(PDFName.of("TU"));
  if (tu instanceof PDFString || tu instanceof PDFHexString) { const s = tu.decodeText().trim(); if (s) return s.slice(0, 200); }
  const last = f.getName().split(".").pop() ?? f.getName();
  return last.replace(/\[\d+\]/g, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_\-]+/g, " ").trim();
}

export async function loadPdf(bytes: Uint8Array) {
  if (String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") throw new ApiError(415, "PDF_REQUIRED", "That isn't a PDF file.");
  try { return await PDFDocument.load(bytes, { ignoreEncryption: true }); }
  catch { throw new ApiError(422, "PDF_UNREADABLE", "We couldn't open this PDF. It may be damaged or password-protected."); }
}

export function readFields(doc: PDFDocument): PdfField[] {
  return doc.getForm().getFields().flatMap((f): PdfField[] => {
    const type = f instanceof PDFTextField ? "text" : f instanceof PDFCheckBox ? "checkbox" : f instanceof PDFRadioGroup ? "radio" : (f instanceof PDFDropdown || f instanceof PDFOptionList) ? "select" : null;
    if (!type || f.isReadOnly()) return [];
    const options = f instanceof PDFRadioGroup || f instanceof PDFDropdown || f instanceof PDFOptionList ? f.getOptions() : undefined;
    const label = labelOf(f);
    const m = matchField({ label, name: f.getName(), type: type === "select" ? "select" : type });
    return [{ name: f.getName(), label, type, options, maxLength: f instanceof PDFTextField ? f.getMaxLength() : undefined, key: m?.key ?? null, via: m?.via }];
  });
}

/** Stored fact → the text a PDF box should show. */
export function textValue(key: string, raw: unknown, label: string | undefined, hint: string): string {
  if (raw == null || raw === "") return "";
  if (Array.isArray(raw)) return raw.join(", ");
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  const def = isFactKey(key) ? fieldDef(key) : null;
  if (def?.type === "date" && typeof raw === "string") return formatDateFor(raw, hint);
  if (def?.type === "enum" && label) return label;
  return String(raw);
}

const pickOption = (options: string[], value: string) => {
  const v = value.trim().toLowerCase();
  return options.find((o) => o.toLowerCase() === v) ?? options.find((o) => o.toLowerCase().startsWith(v) || v.startsWith(o.toLowerCase())) ?? null;
};

/** Write values (by field name) into the form. Returns how many fields were set. */
export function fillFields(doc: PDFDocument, values: Record<string, string>, flatten: boolean) {
  const form = doc.getForm();
  let filled = 0; const skipped: string[] = [];
  for (const [name, value] of Object.entries(values)) {
    if (!value?.trim()) continue;
    let f: PDFField;
    try { f = form.getField(name); } catch { continue; }
    try {
      if (f instanceof PDFTextField) { const max = f.getMaxLength(); f.setText(max ? value.slice(0, max) : value); }
      else if (f instanceof PDFCheckBox) { if (/^(yes|true|1|on|y)$/i.test(value)) f.check(); else f.uncheck(); }
      else if (f instanceof PDFRadioGroup) { const o = pickOption(f.getOptions(), value); if (!o) throw new Error("no option"); f.select(o); }
      else if (f instanceof PDFDropdown || f instanceof PDFOptionList) { const o = pickOption(f.getOptions(), value); if (!o) throw new Error("no option"); f.select(o); }
      else continue;
      filled++;
    } catch { skipped.push(name); }
  }
  try { form.updateFieldAppearances(); } catch { /* non-Latin text: viewers regenerate appearances (NeedAppearances) */ }
  if (flatten) { try { form.flatten(); } catch { /* leave editable if flattening fails */ } }
  return { filled, skipped };
}
