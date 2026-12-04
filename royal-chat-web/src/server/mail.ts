// Sends email (verification codes). Pick a free provider with MAIL_PROVIDER=resend|brevo and set MAIL_API_KEY and MAIL_FROM
// (for example: Royal Chat <noreply@royalmancloud.com>) in /opt/royal-chat/.env. With nothing configured, email sign-up is
// switched off (mailEnabled() is false) instead of pretending to send.
// MAIL_PROVIDER=console only writes the message to the server log. It is for testing and must never be used for real members.

const provider = () => process.env.MAIL_PROVIDER ?? "";

export function mailEnabled(): boolean {
  const p = provider();
  if (p === "console") return true;
  return (p === "resend" || p === "brevo") && !!process.env.MAIL_API_KEY && !!process.env.MAIL_FROM;
}

const parseFrom = (from: string) => {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1].replace(/^"|"$/g, "") || "Royal Chat", email: m[2] } : { name: "Royal Chat", email: from.trim() };
};

export async function sendMail(to: string, subject: string, text: string, html: string): Promise<void> {
  const p = provider();
  if (p === "console") {
    console.log(`[mail:console] to=${to} subject=${subject}\n${text}`);
    return;
  }
  const from = process.env.MAIL_FROM ?? "";
  if (p === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.MAIL_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [to], subject, text, html }),
    });
    if (!res.ok) throw new Error(`Resend ${res.status}`);
    return;
  }
  if (p === "brevo") {
    const f = parseFrom(from);
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": process.env.MAIL_API_KEY ?? "", "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: f, to: [{ email: to }], subject, textContent: text, htmlContent: html }),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}`);
    return;
  }
  throw new Error("No mail provider configured");
}

const WHY: Record<string, string> = {
  signup: "finish creating your Royal Chat account",
  login: "sign in to Royal Chat",
  reset: "reset your Royal Chat password",
  addemail: "add this email address to your Royal Chat account",
};

/** The verification email: the code in large type, how long it lasts, and a warning not to share it. */
export async function sendCodeEmail(to: string, purpose: "signup" | "login" | "reset" | "addemail", code: string): Promise<void> {
  const why = WHY[purpose];
  const text = `Your Royal Chat code is ${code}\n\nUse it to ${why}. It expires in 10 minutes.\nNever share this code with anyone. Royal Chat will never ask you for it.\n\nIf you didn't ask for this, you can ignore this email.`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:480px;margin:auto;padding:24px;color:#14183c">
  <h2 style="margin:0 0 8px">👑 Royal Chat</h2>
  <p>Use this code to ${why}:</p>
  <p style="font-size:34px;letter-spacing:8px;font-weight:700;margin:16px 0;background:#eef0ff;padding:14px;text-align:center;border-radius:12px">${code}</p>
  <p style="color:#555">It expires in 10 minutes. <b>Never share this code</b>; Royal Chat will never ask you for it.</p>
  <p style="color:#888;font-size:13px">If you didn't ask for this, you can ignore this email.</p>
</div>`;
  await sendMail(to, `${code} is your Royal Chat code`, text, html);
}
