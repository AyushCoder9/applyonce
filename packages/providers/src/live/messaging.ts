/**
 * Production messaging. Plain fetch, no SDKs.
 *  - SMS: MSG91 Flow API. India requires TRAI DLT: every SMS must use a pre-approved
 *    template, so OTPs go through MSG91_OTP_TEMPLATE_ID (variable `otp`) and status
 *    notifications through optional MSG91_NOTIFY_TEMPLATE_ID (variable `message`).
 *  - Email: Resend, from a verified domain (EMAIL_FROM).
 */
import type { SmsProvider, EmailProvider } from "../types";

type Env = NodeJS.ProcessEnv;
type Fetch = typeof fetch;

export function msg91Sms(env: Env = process.env, f: Fetch = fetch): SmsProvider {
  return {
    async send(to, text, template) {
      const isOtp = template === "otp";
      const templateId = isOtp ? env.MSG91_OTP_TEMPLATE_ID : env.MSG91_NOTIFY_TEMPLATE_ID;
      if (!templateId) {
        if (isOtp) throw new Error("MSG91_OTP_TEMPLATE_ID is not configured");
        return { id: "skipped:no-notify-template" }; // notifications are optional; in-app inbox still works
      }
      const mobile = to.replace(/\D/g, "").replace(/^(?!91)(\d{10})$/, "91$1");
      const vars = isOtp ? { otp: /\b(\d{4,8})\b/.exec(text)?.[1] ?? "" } : { message: text.slice(0, 140) };
      const res = await f("https://control.msg91.com/api/v5/flow", {
        method: "POST",
        headers: { authkey: env.MSG91_AUTH_KEY ?? "", "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ template_id: templateId, short_url: "0", recipients: [{ mobiles: mobile, ...vars }] }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = await res.json().catch(() => ({})) as { type?: string; message?: string };
      if (!res.ok || json.type !== "success") throw new Error(`SMS failed: ${json.message ?? res.status}`);
      return { id: json.message ?? "msg91" };
    },
  };
}

export function resendEmail(env: Env = process.env, f: Fetch = fetch): EmailProvider {
  return {
    async send(to, subject, html) {
      const res = await f("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${env.RESEND_API_KEY ?? ""}`, "content-type": "application/json" },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, html, reply_to: env.EMAIL_REPLY_TO || undefined }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = await res.json().catch(() => ({})) as { id?: string; message?: string };
      if (!res.ok || !json.id) throw new Error(`Email failed: ${json.message ?? res.status}`);
      return { id: json.id };
    },
  };
}
