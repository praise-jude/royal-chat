// SMS sender. Pick a provider with SMS_PROVIDER=twilio|termii and set its credentials in /opt/royal-chat/.env.
// With nothing configured, phone sign-up is switched off (smsEnabled() is false) instead of pretending to send.

/** Twilio Verify: Twilio generates, sends and checks the code from its own sender, so no phone number has to be bought. */
export const verifyMode = () => process.env.SMS_PROVIDER === "twilio" && !!process.env.TWILIO_VERIFY_SERVICE_SID;

const twilioVerify = async (path: string, form: Record<string, string>) => {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  return fetch(`https://verify.twilio.com/v2/Services/${process.env.TWILIO_VERIFY_SERVICE_SID}/${path}`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64") },
    body: new URLSearchParams(form),
  });
};

export async function startVerify(to: string): Promise<void> {
  const res = await twilioVerify("Verifications", { To: to, Channel: "sms" });
  if (!res.ok) throw new Error(`Twilio Verify ${res.status}`);
}

export async function checkVerify(to: string, code: string): Promise<boolean> {
  const res = await twilioVerify("VerificationCheck", { To: to, Code: code });
  if (!res.ok) return false;
  return ((await res.json()) as { status?: string }).status === "approved";
}

export function smsEnabled(): boolean {
  if (verifyMode()) return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
  const p = process.env.SMS_PROVIDER;
  if (p === "twilio") {
    return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && (process.env.TWILIO_FROM || process.env.TWILIO_MESSAGING_SERVICE_SID));
  }
  if (p === "termii") return !!(process.env.TERMII_API_KEY && process.env.TERMII_SENDER_ID);
  return false;
}

export async function sendSms(to: string, text: string): Promise<void> {
  const provider = process.env.SMS_PROVIDER;
  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID!;
    const body = new URLSearchParams({ To: to, Body: text });
    if (process.env.TWILIO_MESSAGING_SERVICE_SID) body.set("MessagingServiceSid", process.env.TWILIO_MESSAGING_SERVICE_SID);
    else body.set("From", process.env.TWILIO_FROM!);
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64") },
      body,
    });
    if (!res.ok) throw new Error(`Twilio ${res.status}`);
    return;
  }
  if (provider === "termii") {
    const res = await fetch("https://api.ng.termii.com/api/sms/send", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        to: to.replace(/^\+/, ""),
        from: process.env.TERMII_SENDER_ID,
        sms: text,
        type: "plain",
        channel: "generic",
        api_key: process.env.TERMII_API_KEY,
      }),
    });
    if (!res.ok) throw new Error(`Termii ${res.status}`);
    return;
  }
  throw new Error("No SMS provider configured");
}
