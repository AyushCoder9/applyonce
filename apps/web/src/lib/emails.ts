/** Transactional email bodies. Inline styles only — email clients ignore stylesheets. */
const shell = (body: string) => `<!doctype html><html><body style="margin:0;background:#fbfaf7;font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#14141f">
<div style="max-width:480px;margin:0 auto;padding:32px 20px"><div style="font-weight:800;font-size:20px;margin-bottom:20px">ApplyOnce</div>
<div style="background:#fff;border:1px solid #e7e4dc;border-radius:14px;padding:24px">${body}</div>
<p style="color:#7a7a8c;font-size:12px;margin-top:16px">You received this because someone used this address on ApplyOnce. If it wasn't you, ignore this email.</p></div></body></html>`;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export const otpEmail = (otp: string) => shell(`<p style="margin:0 0 12px">Your sign-in code:</p>
<div style="font-size:32px;font-weight:800;letter-spacing:6px">${esc(otp)}</div>
<p style="color:#4b4b5c;margin:16px 0 0">Valid for 10 minutes. Never share it — ApplyOnce staff will never ask for it.</p>`);

export const contactAckEmail = (name: string) => shell(`<p style="margin:0">Hi ${esc(name)},</p><p>Thanks for writing to ApplyOnce. We reply within one working day.</p>`);
