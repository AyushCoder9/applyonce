/**
 * Universal form-field matcher: maps any web/PDF form field to a registry fact key
 * using what a human would read — autocomplete hints, label, placeholder, name/id and
 * the surrounding section heading. Pure and DOM-free so the browser extension and the
 * server-side PDF filler share one implementation (and one test suite).
 *
 * Strategy, most to least certain:
 *  1. HTML `autocomplete` tokens (given-name, postal-code, bday, …).
 *  2. Subject + attribute rules: first decide WHO/WHAT the field is about (father, bank,
 *     current address, class 12 …), then WHICH attribute (name, mobile, PIN …). This is
 *     why "Father's mobile" never lands in the applicant's own mobile.
 *  3. Token overlap against registry labels (English + Hindi) as a catch-all.
 * Anything left unmatched is returned as null — the caller may ask the AI mapper or the user.
 */
import { REGISTRY, REGISTRY_MAP, isFactKey } from "./registry";

export interface FieldDescriptor {
  label?: string | null;
  name?: string | null;
  id?: string | null;
  placeholder?: string | null;
  autocomplete?: string | null;
  /** HTML input type, or "select" | "textarea" | "radio" | "checkbox" | "file". */
  type?: string | null;
  /** Nearest fieldset legend / section heading, e.g. "Father's details". */
  context?: string | null;
}

export interface FieldMatch {
  key: string;
  confidence: number;
  via: "autocomplete" | "rule" | "label";
}

/** Fields we must never touch automatically. */
const NEVER = /captcha|\botp\b|one[\s-]?time|password|passcode|\b(atm|upi|card|login|secret|security|transaction) pin\b|\bm ?pin\b|search|coupon|promo|verification code|security (code|question|answer)|card ?number|\bcvv\b|\bcvc\b|expiry month|credit card|debit card|upi pin|i agree|i hereby|i declare|i confirm|i certify|i acknowledge|terms (and|&) conditions|privacy policy|declaration/;

export function normalize(s?: string | null): string {
  return (s ?? "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .replace(/[_\-.[\]()*:#/\\|]+/g, " ")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function isNeverFill(d: FieldDescriptor): boolean {
  if ((d.type ?? "") === "password") return true;
  return NEVER.test(normalize([d.label, d.name, d.id, d.placeholder].filter(Boolean).join(" ")));
}

// ---------------------------------------------------------------- autocomplete

const AUTOCOMPLETE: Record<string, string> = {
  name: "identity.full_name", "given-name": "identity.first_name", "additional-name": "identity.middle_name", "family-name": "identity.last_name",
  email: "contact.email_primary", tel: "contact.mobile_primary", "tel-national": "contact.mobile_primary", "tel-local": "contact.mobile_primary",
  bday: "identity.dob", sex: "identity.gender", "street-address": "address.@.line1", "address-line1": "address.@.line1", "address-line2": "address.@.line2",
  "address-level3": "address.@.village_town", "address-level2": "address.@.village_town", "address-level1": "address.@.state", "postal-code": "address.@.pincode",
  "country-name": "address.@.country", country: "address.@.country", organization: "employment.current.employer", "organization-title": "employment.current.designation",
  url: "contact.portfolio_url",
};

// ---------------------------------------------------------------- subjects

type Edu = "class10" | "class12" | "graduation" | "postgrad" | "diploma";
type Role = "permanent" | "current" | "correspondence";
const PERSON: [RegExp, "father" | "mother" | "guardian" | "spouse"][] = [
  [/\bfather|पिता|\bdad\b/, "father"], [/\bmother|माता|\bmom\b/, "mother"], [/guardian|अभिभावक/, "guardian"], [/spouse|husband|\bwife\b|पति|पत्नी/, "spouse"],
];
const EDU: [RegExp, Edu][] = [
  [/\b(10th|class (10|x)|std (10|x)|ssc|ssle|matric(ulation)?|high school|secondary school|hslc|10 th)\b|कक्षा 10|दसवीं/, "class10"],
  [/\b(12th|class (12|xii)|std (12|xii)|xii|hsc|intermediate|senior secondary|higher secondary|plus two|\+2|12 th|puc)\b|कक्षा 12|बारहवीं/, "class12"],
  [/post ?grad|\bmaster|\bm ?tech\b|\bm ?sc\b|\bmba\b|\bm ?com\b|\bm ?a\b|\bpg\b/, "postgrad"],
  [/diploma|polytechnic/, "diploma"],
  [/graduat|bachelor|\bb ?tech\b|\bb ?e\b|\bb ?sc\b|\bb ?com\b|\bb ?a\b|\bbca\b|\bbba\b|\bug\b|under ?grad|degree|university|college/, "graduation"],
];
const ROLE: [RegExp, Role][] = [
  [/correspondence|postal address|mailing/, "correspondence"],
  [/current|present|communication|residential|local address/, "current"],
  [/permanent|native|home town|स्थायी/, "permanent"],
];
const pick = <T,>(text: string, table: [RegExp, T][]): T | null => table.find(([re]) => re.test(text))?.[1] ?? null;

// ---------------------------------------------------------------- attribute rules

type Rule = [RegExp, string];
/** Applicant-level rules, ordered: specific before generic. `@` = address role, filled later. */
const SELF_RULES: Rule[] = [
  [/e ?mail|ईमेल/, "contact.email_@"],
  [/linked ?in/, "contact.linkedin_url"],
  [/git ?hub/, "contact.github_url"],
  [/portfolio|personal (web)?site|\bwebsite\b|blog url|\burl\b/, "contact.portfolio_url"],
  [/whats ?app.*(updates|opt|consent)/, "contact.whatsapp_optin"],
  [/mobile|phone|\bcell\b|contact (no|number)|whats ?app|telephone|मोबाइल|फ़ोन/, "contact.mobile_@"],
  [/place of birth|birth ?place|जन्म स्थान/, "identity.place_of_birth"],
  [/date of birth|birth ?date|\bdob\b|\bd o b\b|जन्म तिथि/, "identity.dob"],
  [/gender|\bsex\b|लिंग/, "identity.gender"],
  [/first name|given name|fore ?name|\bfname\b|पहला नाम/, "identity.first_name"],
  [/middle name|मध्य नाम/, "identity.middle_name"],
  [/last name|surname|family name|\blname\b|उपनाम/, "identity.last_name"],
  [/aadha?ar.*(last|4)|last ?(4|four).*aadha?ar/, "identity.aadhaar_last4"],
  [/\bpan\b|permanent account number|पैन/, "identity.pan"],
  [/passport.*(expir|valid)/, "identity.passport_expiry"],
  [/passport (no|number)|\bpassport\b/, "identity.passport_no"],
  [/voter|\bepic\b/, "identity.voter_id"],
  [/(driving|driver'?s?) licen[cs]e.*(expir|valid)/, "identity.dl_expiry"],
  [/driving licen[cs]e|driver'?s? licen[cs]e|\bdl (no|number)\b/, "identity.driving_licence_no"],
  [/apaar|\babc id\b|academic bank/, "identity.apaar_id"],
  [/\babha\b|health id/, "identity.abha_id"],
  [/ration card/, "identity.ration_card_no"],
  [/blood group/, "identity.blood_group"],
  [/marital/, "identity.marital_status"],
  [/mother tongue|मातृभाषा/, "identity.mother_tongue"],
  [/nationality|citizenship|राष्ट्रीयता/, "identity.nationality"],
  [/religion|धर्म/, "category.religion"],
  [/udid/, "category.udid_no"],
  [/(disab|pwd|pwbd|divyang).*(percent|%)/, "category.pwd_percentage"],
  [/(disab|pwd|pwbd).*(type|nature|category)/, "category.pwd_type"],
  [/scribe/, "category.scribe_required"],
  [/disab|\bpwd\b|\bpwbd\b|divyang|दिव्यांग/, "category.pwd"],
  [/ex ?servicem[ae]n/, "category.ex_serviceman_ward"],
  [/kashmiri migrant/, "category.kashmiri_migrant"],
  [/defen[cs]e (personnel|ward)/, "category.defence_ward"],
  [/single girl child/, "category.single_girl_child"],
  [/minority/, "category.minority"],
  [/domicile.*(cert.*(no|number))/, "category.domicile_certificate_no"],
  [/domicile/, "category.domicile_state"],
  [/(category|caste).*(cert.*(no|number))/, "category.certificate_no"],
  [/(category|caste).*issu(e|ing) date|date of issue/, "category.issue_date"],
  [/(category|caste).*valid/, "category.valid_until"],
  [/issuing authority/, "category.issuing_authority"],
  [/\bcategory\b|\bcaste\b|श्रेणी|जाति/, "category.social"],
  [/income cert.*(no|number)/, "family.income_certificate_no"],
  [/family income|annual income|household income|parental income|पारिवारिक आय|वार्षिक आय/, "family.annual_income_total"],
  [/govt servant|government servant|government employee/, "family.parent_govt_servant"],
  [/expected (ctc|salary|compensation|pay)/, "employment.expected_ctc"],
  [/current (ctc|salary|compensation)|\bctc\b|present salary/, "employment.current.ctc"],
  [/notice period/, "employment.notice_period_days"],
  [/(total|years of|work|relevant) experience|experience \(?(in )?years|\bexperience\b/, "employment.experience_years"],
  [/\buan\b/, "employment.current.uan"],
  [/employee (id|code|no)/, "employment.current.employee_id"],
  [/current (employer|company|organi[sz]ation)|employer|company name|organi[sz]ation name|\bcompany\b/, "employment.current.employer"],
  [/designation|job title|current (title|role|position)|\bposition\b/, "employment.current.designation"],
  [/skills?|technologies|tech stack/, "employment.skills"],
  [/professional summary|about (you|yourself|me)|\bbio\b|summary/, "employment.summary"],
  [/preferred language|language preference/, "prefs.language"],
  [/full name|candidate'?s? name|applicant'?s? name|student'?s? name|name of (the )?(candidate|applicant|student)|your name|^name$|^name\b|पूरा नाम|^नाम/, "identity.full_name"],
];
const FILE_RULES: Rule[] = [
  [/resume|\bcv\b|curriculum vitae|बायोडाटा/, "employment.resume"],
  [/signature|हस्ताक्षर/, "identity.signature"],
  [/photo|photograph|passport size|picture|फ़ोटो/, "identity.photo"],
  [/income cert/, "family.income_certificate"],
  [/domicile/, "category.domicile_certificate"],
  [/(category|caste) cert/, "category.certificate"],
  [/passbook|cancell?ed cheque/, "bank.primary.passbook"],
  [/experience letter|relieving/, "employment.history.experience_letter"],
  [/medical (fitness )?cert/, "health.medical_fitness_certificate"],
];
const PERSON_RULES: Rule[] = [
  [/occupation|profession|व्यवसाय/, "occupation"], [/mobile|phone|contact|मोबाइल/, "mobile"], [/e ?mail/, "email"],
  [/income|आय/, "annual_income"], [/qualification|education|शिक्षा/, "education"], [/alive|living|deceased/, "is_alive"],
  [/relation/, "relation"], [/.*/, "name"],
];
const BANK_RULES: Rule[] = [
  [/ifsc/, "ifsc"], [/^name$/, "holder_name"], [/holder|name (as )?(per|in) (bank|account)|beneficiary/, "holder_name"], [/account type|type of account/, "account_type"],
  [/branch/, "branch"], [/(account|a c|acct)( no| number|$)|account number/, "account_no"], [/bank( name)?$|name of (the )?bank|bank name/, "bank_name"],
];
const ADDRESS_RULES: Rule[] = [
  [/pin ?code|postal code|zip|पिन/, "pincode"], [/district|ज़िला|जिला/, "district"], [/\bstate\b|province|राज्य/, "state"], [/country|देश/, "country"],
  [/landmark/, "landmark"], [/city|town|village|tehsil|taluka|mandal|शहर|गाँव/, "village_town"],
  [/line ?2|address 2|street 2|area|locality/, "line2"], [/address|line ?1|house|flat|street|building|पता/, "line1"],
];
const EDU_RULES: Rule[] = [
  [/board/, "board"], [/udise/, "school_udise"], [/aishe/, "aishe_code"], [/university|विश्वविद्यालय/, "university"],
  [/school|institute|college|स्कूल|कॉलेज/, "@institution"], [/start|admission year|joining/, "start_year"],
  [/roll/, "roll_no"], [/cgpa|\bgpa\b|\bcpi\b|sgpa/, "cgpa"], [/percent|%|aggregate|प्रतिशत/, "percentage"],
  [/(obtained|secured|scored)|marks obtained/, "obtained_marks"], [/(max|maximum|total|full) marks/, "total_marks"],
  [/medium/, "medium"], [/backlog/, "backlogs"], [/branch|major|speciali[sz]ation|discipline/, "branch"], [/stream/, "stream"],
  [/degree|course|programme|program/, "degree"], [/status/, "status"], [/year|passing|completion|उत्तीर्ण/, "@year"],
  [/marksheet|certificate/, "@file"],
];

const firstRule = (text: string, rules: Rule[]) => rules.find(([re]) => re.test(text))?.[1] ?? null;

function addressKey(attr: string, role: Role | null) { return `address.${role ?? "permanent"}.${attr}`; }

function eduKey(level: Edu, attr: string): string | null {
  const school = level === "class10" || level === "class12";
  if (attr === "@institution") attr = school ? "school_name" : "college";
  if (attr === "@year") attr = school ? "year" : "end_year";
  if (attr === "@file") attr = school ? "marksheet" : "certificate";
  if (attr === "branch" && level === "class12") attr = "stream";
  if (attr === "stream" && !school) attr = "branch";
  const key = `education.${level}.${attr}`;
  return isFactKey(key) ? key : null;
}

/** Rule layer. Returns a key with `@` placeholders resolved, or null. */
function ruleKey(text: string, ctx: string, isFile: boolean): string | null {
  const both = `${text} ${ctx}`.trim();
  if (isFile) {
    const lvl = pick(both, EDU);
    if (lvl && /marksheet|certificate|degree|mark sheet/.test(text)) return eduKey(lvl, "@file");
    return firstRule(text, FILE_RULES) ?? firstRule(both, FILE_RULES);
  }
  if (/e ?mail/.test(text) && !/father|mother|guardian|spouse|parent/.test(text)) {
    return /alternate|secondary|other|alternative/.test(text) ? "contact.email_secondary" : "contact.email_primary";
  }
  // nominee
  if (/nominee/.test(both)) {
    if (/relation/.test(text)) return "family.nominee.relation";
    if (/birth|dob/.test(text)) return "family.nominee.dob";
    if (/share|%|percent/.test(text)) return "family.nominee.share_pct";
    return "family.nominee.name";
  }
  // a person other than the applicant (label first, then section heading)
  const person = pick(text, PERSON) ?? (/(name|occupation|mobile|income|qualification)/.test(text) ? pick(ctx, PERSON) : null);
  if (person) {
    if (/relation/.test(text) && person === "guardian") return "family.guardian.relation";
    const attr = firstRule(text, PERSON_RULES) ?? "name";
    const key = `family.${person}.${attr}`;
    return isFactKey(key) ? key : `family.${person}.name`;
  }
  // bank
  if (/\bbank\b|ifsc|account (no|number|holder|type)|\ba c no\b|passbook|beneficiary/.test(text) || (/\bbank/.test(ctx) && /account|branch|name|ifsc|type/.test(text))) {
    const attr = firstRule(text, BANK_RULES);
    if (attr) return `bank.primary.${attr}`;
  }
  // education
  const lvl = pick(text, EDU) ?? (/board|school|marks|percent|cgpa|roll|year|passing|stream|medium|degree|university|college|branch|course/.test(text) ? pick(ctx, EDU) : null);
  if (lvl) {
    const attr = firstRule(text, EDU_RULES);
    if (attr) { const k = eduKey(lvl, attr); if (k) return k; }
  }
  // address (but not e-mail / web / IP "address")
  const addressy = /address|pin ?code|postal|zip|district|\bstate\b|country|city|town|village|landmark|locality|tehsil|taluka|पता|पिन|राज्य|ज़िला|जिला/.test(text);
  if (addressy && !/ip address|web address|domicile|birth|e ?mail/.test(text)) {
    const attr = firstRule(text, ADDRESS_RULES);
    if (attr) return addressKey(attr, pick(text, ROLE) ?? pick(ctx, ROLE));
  }
  const self = firstRule(text, SELF_RULES);
  if (self) {
    if (self.endsWith("_@")) {
      const alt = /alternate|secondary|other|alternative|landline/.test(text);
      return self.replace("_@", alt ? "_secondary" : "_primary");
    }
    return self;
  }
  return null;
}

// ---------------------------------------------------------------- label similarity fallback

const STOP = new Set(["the", "of", "your", "enter", "please", "in", "a", "an", "and", "or", "to", "for", "as", "on", "no", "number", "is", "please", "select", "choose", "applicant", "candidate"]);
const tokens = (s: string) => new Set(normalize(s).split(" ").filter((w) => w.length > 1 && !STOP.has(w)));
const LABEL_INDEX = REGISTRY.filter((d) => !d.system && !d.derived).map((d) => ({ key: d.key, type: d.type, en: tokens(d.label.en), hi: normalize(d.label.hi) }));

function similarityKey(text: string, isFile: boolean): { key: string; score: number } | null {
  const q = tokens(text);
  if (!q.size) return null;
  let best: { key: string; score: number } | null = null;
  for (const e of LABEL_INDEX) {
    if ((e.type === "file_ref") !== isFile) continue;
    if (e.hi && text.includes(e.hi)) return { key: e.key, score: 0.9 };
    let inter = 0;
    for (const w of q) if (e.en.has(w)) inter++;
    const score = inter / (q.size + e.en.size - inter);
    if (score > (best?.score ?? 0)) best = { key: e.key, score };
  }
  return best && best.score >= 0.6 ? best : null;
}

// ---------------------------------------------------------------- public API

export function matchField(d: FieldDescriptor): FieldMatch | null {
  if (isNeverFill(d)) return null;
  const isFile = (d.type ?? "") === "file";
  const ctx = normalize(d.context);
  // "Why do you want…?" is a free-text question, not a profile field; only yes/no facts may answer one.
  const isQuestion = /\?\s*$|^(why|what|how|describe|tell|explain|briefly|share|do you|are you|have you|will you|would you|can you)\b/.test(normalize(d.label));
  const accept = (key: string | null, confidence: number, via: FieldMatch["via"]): FieldMatch | null => {
    if (!key || !isFactKey(key)) return null;
    const def = REGISTRY_MAP.get(key)!;
    if (def.system || (def.type === "file_ref") !== isFile) return null;
    if (isQuestion && def.type !== "bool") return null;
    // A multi-line box is a free-text answer: never put a number/date/enum in it.
    if ((d.type ?? "") === "textarea" && !["text", "string", "string[]"].includes(def.type)) return null;
    return { key, confidence, via };
  };

  const ac = (d.autocomplete ?? "").toLowerCase().trim().split(/\s+/).filter((x) => x && x !== "on" && x !== "off" && !x.startsWith("section-"));
  const acToken = ac[ac.length - 1];
  if (acToken && AUTOCOMPLETE[acToken]) {
    const role = ac.includes("shipping") ? "current" : pick(`${normalize(d.label)} ${ctx}`, ROLE);
    const m = accept(AUTOCOMPLETE[acToken]!.replace("@", role ?? "permanent"), 0.97, "autocomplete");
    if (m) return m;
  }

  const label = normalize(d.label) || normalize(d.placeholder);
  const candidates = [label, normalize(d.placeholder), normalize(d.name), normalize(d.id)].filter((x, i, a) => x && a.indexOf(x) === i);
  for (const [i, text] of candidates.entries()) {
    const m = accept(ruleKey(text, ctx, isFile), i === 0 ? 0.9 : 0.75, "rule");
    if (m) return m;
  }
  const sim = similarityKey(label || candidates[0] || "", isFile);
  return sim ? accept(sim.key, Math.min(0.85, sim.score), "label") : null;
}

// ---------------------------------------------------------------- value helpers

/** Split a full name for first/middle/last fields when only the full name is stored. */
export function nameParts(full: string): { first: string; middle: string; last: string } {
  const p = full.trim().split(/\s+/).filter(Boolean);
  if (p.length <= 1) return { first: p[0] ?? "", middle: "", last: "" };
  return { first: p[0]!, middle: p.slice(1, -1).join(" "), last: p[p.length - 1]! };
}

/**
 * Format an ISO date (yyyy-mm-dd) the way a field asks for it. The hint is any text
 * near the field (placeholder, pattern, label) like "DD/MM/YYYY" or "mm-dd-yyyy".
 * Defaults to the Indian DD/MM/YYYY when the field gives no hint.
 */
export function formatDateFor(iso: string, hint?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const [, y, mo, d] = m as unknown as [string, string, string, string];
  const h = (hint ?? "").toLowerCase();
  const f = /(dd|mm|yyyy|yy)([\/.\- ])(dd|mm|yyyy|yy)\2(dd|mm|yyyy|yy)/.exec(h);
  if (!f) return `${d}/${mo}/${y}`;
  const parts = { dd: d, mm: mo, yyyy: y, yy: y.slice(2) } as Record<string, string>;
  return [f[1], f[3], f[4]].map((x) => parts[x!]).join(f[2]);
}
export { REGISTRY_MAP } from "./registry";
