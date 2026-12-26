import { describe, it, expect } from "vitest";
import { verifyStripeSignature, signStripePayload } from "./stripe-signature";

describe("Stripe webhook signature", () => {
  const body = JSON.stringify({ id: "evt_1", type: "customer.subscription.updated" });
  it("accepts a correctly signed, fresh payload", () => {
    expect(verifyStripeSignature(body, signStripePayload(body, "whsec_x"), "whsec_x")).toBe(true);
  });
  it("rejects tampering, wrong secret, stale timestamps and missing headers", () => {
    const h = signStripePayload(body, "whsec_x");
    expect(verifyStripeSignature(body + " ", h, "whsec_x")).toBe(false);
    expect(verifyStripeSignature(body, h, "whsec_y")).toBe(false);
    expect(verifyStripeSignature(body, signStripePayload(body, "whsec_x", 1000), "whsec_x", 1000 + 301)).toBe(false);
    expect(verifyStripeSignature(body, null, "whsec_x")).toBe(false);
    expect(verifyStripeSignature(body, h, "")).toBe(false);
  });
});
