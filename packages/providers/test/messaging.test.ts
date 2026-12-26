import { describe, it, expect } from "vitest";
import { msg91Sms, resendEmail, getProviders, providerReadiness } from "../src";

const fakeFetch = (reply: unknown, status = 200) => {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify(reply), { status }); }) as unknown as typeof fetch;
  return { f, calls };
};

describe("live messaging", () => {
  it("sends OTP through the DLT template with only the code", async () => {
    const { f, calls } = fakeFetch({ type: "success", message: "req1" });
    const r = await msg91Sms({ MSG91_AUTH_KEY: "k", MSG91_OTP_TEMPLATE_ID: "t1" }, f).send("+919876543210", "482913 is your ApplyOnce OTP.", "otp");
    expect(r.id).toBe("req1");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ template_id: "t1", short_url: "0", recipients: [{ mobiles: "919876543210", otp: "482913" }] });
  });
  it("skips notifications when no notify template is approved", async () => {
    const { f, calls } = fakeFetch({});
    expect((await msg91Sms({ MSG91_AUTH_KEY: "k", MSG91_OTP_TEMPLATE_ID: "t1" }, f).send("+919876543210", "hi")).id).toMatch(/skipped/);
    expect(calls).toHaveLength(0);
  });
  it("surfaces provider failures", async () => {
    const { f } = fakeFetch({ type: "error", message: "bad template" }, 400);
    await expect(msg91Sms({ MSG91_AUTH_KEY: "k", MSG91_OTP_TEMPLATE_ID: "t1" }, f).send("9876543210", "123456", "otp")).rejects.toThrow(/bad template/);
  });
  it("sends email via Resend", async () => {
    const { f, calls } = fakeFetch({ id: "em1" });
    expect((await resendEmail({ RESEND_API_KEY: "re", EMAIL_FROM: "ApplyOnce <hi@x.in>" }, f).send("a@b.in", "Hi", "<p>x</p>")).id).toBe("em1");
    expect(calls[0]!.url).toBe("https://api.resend.com/emails");
  });
  it("refuses mock providers in production mode", async () => {
    await expect(getProviders({ APPLYONCE_MODE: "production" }).sms.send("1", "2", "otp")).rejects.toThrow(/not allowed/);
    expect(providerReadiness({ APPLYONCE_MODE: "production" }).every((p) => p.state !== "demo")).toBe(true);
  });
  it("is live only when fully configured, and never silently falls back to mock", async () => {
    expect(providerReadiness({ PROVIDER_SMS: "msg91" }).find((p) => p.id === "sms")!.state).toBe("misconfigured");
    expect(providerReadiness({ PROVIDER_SMS: "msg91", MSG91_AUTH_KEY: "k", MSG91_OTP_TEMPLATE_ID: "t" }).find((p) => p.id === "sms")!.state).toBe("live");
    await expect(getProviders({ PROVIDER_SMS: "msg91" }).sms.send("1", "2", "otp")).rejects.toThrow(/MSG91/);
  });
});
