import { describe, it, expect } from "vitest";
import { parseUploadLimits, acceptsMime } from "../src/lib/image";

describe("parseUploadLimits", () => {
  it("reads typical exam-portal photo rules", () => {
    const l = parseUploadLimits("Upload photograph (JPG/JPEG, 10 KB to 200 KB, 3.5cm x 4.5cm)", ".jpg,.jpeg");
    expect(l).toMatchObject({ maxBytes: 200 * 1024, minBytes: 10 * 1024, types: ["image/jpeg"] });
  });
  it("reads pixel dimensions and MB limits", () => {
    const l = parseUploadLimits("Signature: 140 x 60 pixels, max 1 MB");
    expect(l).toMatchObject({ width: 140, height: 60, maxBytes: 1024 * 1024 });
  });
  it("falls back to type words when accept is missing", () => {
    expect(parseUploadLimits("Resume (PDF only)").types).toEqual(["application/pdf"]);
    expect(acceptsMime(parseUploadLimits("Resume (PDF only)"), "image/png")).toBe(false);
    expect(acceptsMime(parseUploadLimits("Any file"), "image/png")).toBe(true);
  });
});
