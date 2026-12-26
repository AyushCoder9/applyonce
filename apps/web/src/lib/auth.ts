import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { phoneNumber, emailOTP } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { passkey } from "@better-auth/passkey";
import { db, t, eq, getDek, putFact, audit } from "@applyonce/db";
import { providers, MOCK_OTP } from "@applyonce/providers";
import { demoPortalUrl, deploymentAppUrl } from "./urls";
import { demoMode, googleEnabled } from "./mode";
import { otpEmail } from "./emails";

const mockSms = demoMode();
if (process.env.APPLYONCE_MODE === "production" && (!process.env.BETTER_AUTH_SECRET || process.env.BETTER_AUTH_SECRET.length < 32)) throw new Error("BETTER_AUTH_SECRET (32+ chars) is required in production");
const url = process.env.BETTER_AUTH_URL ?? deploymentAppUrl();

export const auth = betterAuth({
  baseURL: url,
  secret: process.env.BETTER_AUTH_SECRET ?? "dev-secret-change-me-dev-secret-change-me",
  database: drizzleAdapter(db, { provider: "pg", schema: { user: t.user, session: t.session, account: t.account, verification: t.verification, passkey: t.passkey } }),
  trustedOrigins: [url, demoPortalUrl(), "chrome-extension://*"].filter((origin): origin is string => Boolean(origin)),
  socialProviders: googleEnabled() ? { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, prompt: "select_account" } } : {},
  account: { accountLinking: { enabled: true, trustedProviders: ["google", "email-otp"] } },
  user: { additionalFields: { locale: { type: "string", required: false, defaultValue: "en" }, role: { type: "string", required: false, defaultValue: "citizen", input: false } } },
  session: {
    additionalFields: { steppedUpAt: { type: "date", required: false, input: false }, activeProfileId: { type: "string", required: false, input: false } },
    expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24,
  },
  rateLimit: { enabled: true, window: 60, max: 60, customRules: { "/email-otp/send-verification-otp": { window: 60, max: mockSms ? 30 : 3 }, "/sign-in/email-otp": { window: 60, max: mockSms ? 30 : 5 }, "/phone-number/send-otp": { window: 60, max: mockSms ? 30 : 3 }, "/phone-number/verify": { window: 60, max: mockSms ? 30 : 5 } } },
  plugins: [
    phoneNumber({
      otpLength: 6, expiresIn: 300, allowedAttempts: 5,
      phoneNumberValidator: (p) => /^\+91[6-9]\d{9}$/.test(p),
      sendOTP: async ({ phoneNumber: to, code }) => { await providers.sms.send(to, `${code} is your ApplyOnce OTP. Valid 5 min. Never share it.`, "otp"); },
      ...(mockSms ? { verifyOTP: async ({ code }) => code === MOCK_OTP } : {}), // ponytail: fixed demo OTP in mock; real check in live
      signUpOnVerification: { getTempEmail: (p) => `${p.replace(/\D/g, "")}@phone.applyonce.local`, getTempName: () => "New user" },
    }),
    emailOTP({
      otpLength: 6, expiresIn: 600, allowedAttempts: 5, storeOTP: "hashed",
      sendVerificationOTP: async ({ email, otp }) => { await providers.email.send(email, `${otp} is your ApplyOnce sign-in code`, otpEmail(otp)); },
    }),
    passkey({ rpID: process.env.APPLYONCE_RP_ID ?? "localhost", rpName: process.env.APPLYONCE_RP_NAME ?? "ApplyOnce", origin: url, authenticatorSelection: { residentKey: "preferred", userVerification: "preferred" } }),
    nextCookies(),
  ],
  databaseHooks: {
    session: { create: { before: async (session) => {
      // Suspended accounts cannot start new sessions (existing ones are revoked on suspension).
      const u = await db.query.user.findFirst({ where: eq(t.user.id, session.userId), columns: { suspendedAt: true } });
      if (u?.suspendedAt) return false;
    }, after: async (session, context) => {
      // This hook runs after the passkey assertion has been verified by better-auth.
      if (context?.path === "/passkey/verify-authentication") await db.update(t.session).set({steppedUpAt:new Date()}).where(eq(t.session.id,session.id));
    } } },
    user: { create: { after: async (user) => {
      // every user gets a self profile + a data key
      const [p] = await db.insert(t.profiles).values({ ownerUserId: user.id, kind: "self", displayName: !user.name?.trim() || user.name === "New user" ? "You" : user.name.trim() }).returning();
      const dek = await getDek(user.id);
      const phone = (user as { phoneNumber?: string }).phoneNumber?.replace(/^\+91/, "");
      const email = user.email && !user.email.endsWith("@phone.applyonce.local") ? user.email : null;
      if (email && user.emailVerified) await putFact(dek, { profileId: p!.id, key: "contact.email_primary", value: email, source: "provider_verified", verifiedBy: "email_link" }).catch(() => {});
      if (phone && /^[6-9]\d{9}$/.test(phone)) await putFact(dek, { profileId: p!.id, key: "contact.mobile_primary", value: phone, source: "provider_verified", verifiedBy: "otp" });
      await audit({ actorUserId: user.id, action: "user.create", targetType: "user", targetId: user.id });
    } } },
  },
});
export type Auth = typeof auth;
