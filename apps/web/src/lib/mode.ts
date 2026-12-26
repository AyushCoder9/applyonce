/**
 * Demo mode = the public synthetic sandbox: mock SMS with the fixed OTP 123456, mock providers.
 * A real deployment sets APPLYONCE_MODE=production, which disables every mock path.
 */
export const demoMode = () => process.env.APPLYONCE_MODE !== "production" && (process.env.PROVIDER_SMS ?? "mock") === "mock";
export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
