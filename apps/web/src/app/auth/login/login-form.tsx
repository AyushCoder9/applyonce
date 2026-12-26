"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, TextField, Label, Input, Description, FieldError, InputOTP, Alert } from "@heroui/react";
import { Fingerprint } from "lucide-react";
import { authClient } from "@/lib/auth-client";

export function LoginForm({ next, mode, mock, google }: { next: string; mode: "login" | "register"; mock: boolean; google: boolean }) {
  const router = useRouter();
  const [method, setMethod] = useState<"phone" | "email">("phone");
  const [email, setEmail] = useState("");
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const valid = /^[6-9]\d{9}$/.test(phone);
  const e164 = `+91${phone}`;

  const sendOtp = async () => {
    setErr(null); setBusy(true);
    const r = method === "email"
      ? await authClient.emailOtp.sendVerificationOtp({ email: email.trim().toLowerCase(), type: "sign-in" })
      : await authClient.phoneNumber.sendOtp({ phoneNumber: e164 });
    setBusy(false);
    if (r.error) return setErr(r.error.message ?? "Could not send OTP. Try again in a minute.");
    setStep("otp");
  };
  const verify = async (c = code) => {
    if (c.length !== 6) return;
    setErr(null); setBusy(true);
    const r = method === "email"
      ? await authClient.signIn.emailOtp({ email: email.trim().toLowerCase(), otp: c })
      : await authClient.phoneNumber.verify({ phoneNumber: e164, code: c, disableSession: false });
    setBusy(false);
    if (r.error) return setErr(r.error.message ?? "Wrong OTP. Check and try again.");
    router.push(next); router.refresh();
  };
  const withGoogle = async () => {
    setErr(null); setBusy(true);
    const r = await authClient.signIn.social({ provider: "google", callbackURL: next, newUserCallbackURL: "/welcome" });
    if (r?.error) { setBusy(false); setErr("Google sign-in failed. Try OTP instead."); }
  };
  const passkey = async () => {
    setErr(null); setBusy(true);
    const r = await authClient.signIn.passkey();
    setBusy(false);
    if (r?.error) return setErr("Passkey sign-in failed. Use OTP instead.");
    router.push(next); router.refresh();
  };

  return (
    <div className="card p-6 sm:p-8">
      <h1 className="text-2xl font-bold">{mode === "register" ? "Create your ApplyOnce" : "Welcome back"}</h1>
      <p className="mt-1 text-ink-2">{step === "phone" ? `We’ll send a one-time code to your ${method === "email" ? "email" : "mobile"}.` : `Enter the 6-digit code sent to ${method === "email" ? email : `+91 ${phone}`}.`}</p>
      {mock && <Alert status="accent" className="mt-4"><Alert.Indicator /><Alert.Content><Alert.Title>Demo mode</Alert.Title><Alert.Description>Any Indian mobile works. OTP is <b>123456</b>. Try 9876543210 (Aarav, student) or 9876500002 (Sunita, parent).</Alert.Description></Alert.Content></Alert>}
      {err && <Alert status="danger" className="mt-4"><Alert.Indicator /><Alert.Content><Alert.Title>{err}</Alert.Title></Alert.Content></Alert>}
      {step === "phone" ? (
        <div className="mt-6 grid gap-4">
          {google && <Button type="button" variant="outline" size="lg" onPress={withGoogle} isDisabled={busy}><GoogleMark />Continue with Google</Button>}
          <div role="tablist" aria-label="Sign-in method" className="grid grid-cols-2 rounded-pill border border-line bg-surface-2 p-1 text-sm font-semibold">
            {(["phone", "email"] as const).map((m) => <button key={m} type="button" role="tab" aria-selected={method === m} onClick={() => { setMethod(m); setErr(null); }} className={`rounded-pill py-2 ${method === m ? "bg-surface shadow-sm" : "text-ink-2"}`}>{m === "phone" ? "Mobile" : "Email"}</button>)}
          </div>
          {method === "phone" ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (valid) sendOtp(); }}>
          <TextField name="phone" type="tel" inputMode="numeric" isInvalid={phone.length > 0 && !valid} value={phone} onChange={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))} isRequired autoFocus>
            <Label>Mobile number</Label>
            <div className="flex items-center gap-2"><span className="rounded-md border border-line bg-surface-2 px-3 py-2.5 text-ink-2">+91</span><Input placeholder="10-digit mobile" className="flex-1" /></div>
            <Description>Same number as your Aadhaar makes verification faster.</Description>
            <FieldError>Enter a valid 10-digit Indian mobile number</FieldError>
          </TextField>
          <Button type="submit" size="lg" className="cta" isDisabled={!valid || busy} isPending={busy}>Send OTP</Button>
          <Button type="button" variant="outline" size="lg" onPress={passkey} isDisabled={busy}><Fingerprint className="size-5" />Sign in with passkey</Button>
        </form>
          ) : (
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (emailValid) sendOtp(); }}>
              <TextField name="email" type="email" isInvalid={email.length > 3 && !emailValid} value={email} onChange={setEmail} isRequired>
                <Label>Email</Label>
                <Input placeholder="you@example.com" autoComplete="email" />
                <FieldError>Enter a valid email address</FieldError>
              </TextField>
              <Button type="submit" size="lg" className="cta" isDisabled={!emailValid || busy} isPending={busy}>Email me a code</Button>
            </form>
          )}
        </div>
      ) : (
        <form className="mt-6 grid gap-4" onSubmit={(e) => { e.preventDefault(); verify(); }}>
          <InputOTP maxLength={6} value={code} onChange={(v) => { setCode(v); if (v.length === 6) verify(v); }} autoFocus aria-label="One-time code">
            <InputOTP.Group>{[0, 1, 2, 3, 4, 5].map((i) => <InputOTP.Slot key={i} index={i} />)}</InputOTP.Group>
          </InputOTP>
          <Button type="submit" size="lg" className="cta" isDisabled={code.length !== 6 || busy} isPending={busy}>Verify & continue</Button>
          <div className="flex justify-between text-sm"><button type="button" className="text-brand-600 underline" onClick={() => setStep("phone")}>{method === "email" ? "Change email" : "Change number"}</button><button type="button" className="text-brand-600 underline" onClick={sendOtp} disabled={busy}>Resend code</button></div>
        </form>
      )}
      <p className="mt-6 text-xs text-ink-3">By continuing you agree to the <a href="/terms" className="underline">Terms</a> and <a href="/privacy" className="underline">Privacy notice</a>. Your data is encrypted and shared only with your consent.</p>
    </div>
  );
}

function GoogleMark() {
  return <svg viewBox="0 0 24 24" className="size-5" aria-hidden><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z"/></svg>;
}
