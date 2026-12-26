import { describe, it, expect } from "vitest";
import { matchField, formatDateFor, nameParts, isNeverFill, type FieldDescriptor } from "../src";

const k = (d: FieldDescriptor | string) => matchField(typeof d === "string" ? { label: d, type: "text" } : d)?.key ?? null;

describe("matchField: labels seen on real Indian exam, scholarship and job forms", () => {
  const cases: [FieldDescriptor | string, string | null][] = [
    ["Candidate's Name", "identity.full_name"],
    ["Name", "identity.full_name"],
    ["Full Name (as per Aadhaar)", "identity.full_name"],
    ["First Name", "identity.first_name"],
    ["Surname", "identity.last_name"],
    ["Father's Name", "family.father.name"],
    ["Mother's Name", "family.mother.name"],
    ["Father's Mobile Number", "family.father.mobile"],
    ["Father's Occupation", "family.father.occupation"],
    [{ label: "Name", context: "Father's details", type: "text" }, "family.father.name"],
    [{ label: "Occupation", context: "Mother / Guardian details — Mother", type: "text" }, "family.mother.occupation"],
    ["Date of Birth (DD/MM/YYYY)", "identity.dob"],
    ["Gender", "identity.gender"],
    ["Sex", "identity.gender"],
    ["Email Address", "contact.email_primary"],
    ["Alternate Email ID", "contact.email_secondary"],
    ["Mobile No.", "contact.mobile_primary"],
    ["Alternate mobile number", "contact.mobile_secondary"],
    ["PAN Number", "identity.pan"],
    ["Category", "category.social"],
    ["Category certificate number", "category.certificate_no"],
    ["Domicile State", "category.domicile_state"],
    ["Person with Disability (PwD)", "category.pwd"],
    ["Pin Code", "address.permanent.pincode"],
    [{ label: "PIN code", name: "pin", type: "text" }, "address.permanent.pincode"],
    ["UPI PIN", null],
    ["Present Address - PIN code", "address.current.pincode"],
    [{ label: "District", context: "Correspondence address", type: "text" }, "address.correspondence.district"],
    ["State", "address.permanent.state"],
    ["City / Town / Village", "address.permanent.village_town"],
    ["Address Line 1", "address.permanent.line1"],
    ["Class 12 Percentage", "education.class12.percentage"],
    ["10th Board", "education.class10.board"],
    ["Year of passing (12th)", "education.class12.year"],
    [{ label: "Roll number", context: "Class X details", type: "text" }, "education.class10.roll_no"],
    ["University name", "education.graduation.university"],
    ["B.Tech CGPA", "education.graduation.cgpa"],
    ["IFSC Code", "bank.primary.ifsc"],
    ["Bank Account Number", "bank.primary.account_no"],
    ["Name of the Bank", "bank.primary.bank_name"],
    ["Account holder name", "bank.primary.holder_name"],
    ["Annual family income", "family.annual_income_total"],
    ["LinkedIn Profile", "contact.linkedin_url"],
    ["GitHub URL", "contact.github_url"],
    ["Current CTC", "employment.current.ctc"],
    ["Expected CTC", "employment.expected_ctc"],
    ["Notice Period (in days)", "employment.notice_period_days"],
    ["Current Company", "employment.current.employer"],
    ["Total years of experience", "employment.experience_years"],
    ["पिता का नाम", "family.father.name"],
    ["जन्म तिथि", "identity.dob"],
    [{ label: "", name: "candidate_name", type: "text" }, "identity.full_name"],
    [{ label: "", name: "fatherName", type: "text" }, "family.father.name"],
    [{ label: "Enter text", autocomplete: "given-name", type: "text" }, "identity.first_name"],
    [{ label: "", autocomplete: "section-x shipping postal-code", type: "text" }, "address.current.pincode"],
    [{ label: "Upload Resume", type: "file" }, "employment.resume"],
    [{ label: "Upload Photograph (max 50 KB)", type: "file" }, "identity.photo"],
    [{ label: "Upload Signature", type: "file" }, "identity.signature"],
    [{ label: "Upload Class 10 marksheet", type: "file" }, "education.class10.marksheet"],
    // never guess on these
    ["Enter Captcha", null],
    [{ label: "I hereby declare that the information given is true", type: "checkbox" }, null],
    ["OTP", null],
    [{ label: "Password", type: "password" }, null],
    ["Why do you want to join our company?", null],
    [{ label: "Describe your experience with distributed systems", type: "textarea" }, null],
    ["Aadhaar Number", null],
    ["Are you a person with disability?", "category.pwd"],
    [{ label: "Photo", type: "text" }, null],
  ];
  it.each(cases)("%o → %s", (d, want) => expect(k(d)).toBe(want));

  it("keeps the applicant's mobile out of the father's field and vice versa", () => {
    expect(k("Father's phone")).not.toBe("contact.mobile_primary");
    expect(k("Your phone")).toBe("contact.mobile_primary");
  });
});

describe("value helpers", () => {
  it("formats dates the way the field asks", () => {
    expect(formatDateFor("2007-03-14")).toBe("14/03/2007");
    expect(formatDateFor("2007-03-14", "MM-DD-YYYY")).toBe("03-14-2007");
    expect(formatDateFor("2007-03-14", "yyyy.mm.dd")).toBe("2007.03.14");
    expect(formatDateFor("not a date")).toBe("not a date");
  });
  it("splits names", () => {
    expect(nameParts("Aarav Kumar Sharma")).toEqual({ first: "Aarav", middle: "Kumar", last: "Sharma" });
    expect(nameParts("Aarav")).toEqual({ first: "Aarav", middle: "", last: "" });
  });
  it("flags fields that must never be auto-filled", () => {
    expect(isNeverFill({ label: "Security question answer" })).toBe(true);
    expect(isNeverFill({ label: "PIN code" })).toBe(false);
  });
});
