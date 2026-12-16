"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import PasswordInput from "@/components/PasswordInput";
import Scene3D from "@/components/Scene3D";
import { api } from "@/lib/api";

type Step = "welcome" | "register" | "login" | "phone" | "code" | "forgot" | "reset" | "emailcode";

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [opening, setOpening] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [emailMode, setEmailMode] = useState<"signup" | "login">("signup");
  const [emailTo, setEmailTo] = useState("");
  const [ecode, setEcode] = useState("");

  async function sendCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/phone/start", { body: { phone } });
      setStep("code");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/phone/verify", { body: { phone, code, displayName: needsName ? displayName : undefined } });
      router.replace("/");
    } catch (err) {
      const msg = (err as Error).message;
      if ((err as { status?: number }).status === 422) setNeedsName(true);
      setError(msg);
      setBusy(false);
    }
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset/start", { body: { identifier } });
      setStep("reset");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function finishReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/auth/reset/finish", { body: { identifier, code: resetCode, password: newPassword } });
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (step === "register" && username.includes("@")) {
        await api("/auth/email/start", { body: { email: username, displayName, password, ref: new URLSearchParams(window.location.search).get("ref") ?? undefined } });
        setEmailMode("signup");
        setEmailTo(username.trim());
        setEcode("");
        setStep("emailcode");
        setBusy(false);
        return;
      }
      if (step === "register") {
        setError("Please sign up with your email address. We send you a code to confirm it, so each person has just one account.");
        setBusy(false);
        return;
      }
      await api("/auth/login", { body: { username, password } });
      setOpening(true); // signed in: the app is loading now
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  // Sign in without a password: email a code to the address typed in the sign-in box.
  async function emailLoginCode() {
    if (!username.includes("@")) return setError("Type your email address in the box above first.");
    setBusy(true);
    setError("");
    try {
      await api("/auth/email/login/start", { body: { email: username } });
      setEmailMode("login");
      setEmailTo(username.trim());
      setEcode("");
      setStep("emailcode");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  async function verifyEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(emailMode === "signup" ? "/auth/email/verify" : "/auth/email/login/verify", { body: { email: emailTo, code: ecode } });
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  async function resendEmail() {
    setBusy(true);
    setError("");
    try {
      if (emailMode === "signup") await api("/auth/email/start", { body: { email: emailTo, displayName, password } });
      else await api("/auth/email/login/start", { body: { email: emailTo } });
      setError("A new code is on its way.");
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  // If a step takes more than a few seconds, tell the person it is still working (slow connection) instead of looking stuck.
  useEffect(() => {
    if (!busy) {
      const t0 = setTimeout(() => setSlow(false), 0);
      return () => clearTimeout(t0);
    }
    const t = setTimeout(() => setSlow(true), 6000);
    return () => clearTimeout(t);
  }, [busy]);

  const go = (s: Step) => {
    setStep(s);
    setError("");
  };

  return (
    <main className="onboard">
      {step === "welcome" && (
        <div className="onboard-card center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={88} height={88} style={{ borderRadius: 24, boxShadow: "0 10px 40px rgba(111,134,255,.45)" }} />
          <h1>Royal Chat</h1>
          <p className="text-muted">Messaging built for the world. Private, fast, and yours.</p>
          <button type="button" className="btn btn-primary block" onClick={() => go("phone")}>
            Sign in or sign up with phone number
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => go("register")}>
            Create an account with email or username
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => go("login")}>
            I already have an account
          </button>
          <a className="btn btn-ghost block" href="/download" style={{ textAlign: "center" }}>
            Get the Android app
          </a>
        </div>
      )}

      {step === "phone" && (
        <form className="onboard-card" onSubmit={sendCode}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go("welcome")}>
            <ArrowLeft size={20} />
          </button>
          <h2>Enter your number</h2>
          <p className="text-muted">Already have an account with this number? You&apos;ll be signed in. New number? We&apos;ll create your account. We&apos;ll text you a verification code. Include your country code, or start with 0 for a Nigerian number.</p>
          <input
            className="input"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-label="Phone number"
            placeholder="+234 801 234 5678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            autoFocus
            required
          />
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy || phone.replace(/\D/g, "").length < 8}>
            {busy ? "Sending…" : "Send code"}
          </button>
          {error && (
            <button type="button" className="btn btn-secondary block" onClick={() => go("register")}>
              Sign up with email or username instead
            </button>
          )}
        </form>
      )}

      {step === "code" && (
        <form className="onboard-card" onSubmit={verifyCode}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => { setCode(""); go("phone"); }}>
            <ArrowLeft size={20} />
          </button>
          <h2>Verify your number</h2>
          <p className="text-muted">Enter the 6-digit code we sent to {phone}.</p>
          <input
            className="input otp"
            aria-label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="······"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            autoFocus
          />
          {needsName && (
            <label className="field">
              Your name
              <input
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Amara Chen"
                maxLength={60}
                autoComplete="name"
                required
              />
            </label>
          )}
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy || code.length !== 6}>
            {busy ? "Checking…" : "Verify"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={sendCode} disabled={busy}>
            Resend code
          </button>
        </form>
      )}

      {step === "forgot" && (
        <form className="onboard-card" onSubmit={sendReset}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go("login")}>
            <ArrowLeft size={20} />
          </button>
          <h2>Reset your password</h2>
          <p className="text-muted">Enter your email, username or phone number. We&apos;ll send a code to the email or phone saved on your account.</p>
          <input className="input" aria-label="Email, username or phone number" placeholder="you@mail.com, username or +234 801 234 5678" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoCapitalize="none" autoFocus required />
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy || !identifier.trim()}>
            {busy ? "Sending…" : "Send code"}
          </button>
        </form>
      )}

      {step === "emailcode" && (
        <form className="onboard-card" onSubmit={verifyEmail}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go(emailMode === "signup" ? "register" : "login")}>
            <ArrowLeft size={20} />
          </button>
          <h2>Check your email</h2>
          <p className="text-muted">
            We sent a 6-digit code to <b>{emailTo}</b>. It can take a minute, and may be in your spam folder.
          </p>
          <input className="input otp" aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="······" value={ecode} onChange={(e) => setEcode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus />
          {error && (
            <p role="alert" style={{ margin: 0, color: error.startsWith("A new code") ? "inherit" : "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy || ecode.length !== 6}>
            {busy ? "Checking…" : emailMode === "signup" ? "Verify and create my account" : "Verify and sign in"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={resendEmail} disabled={busy}>
            Send the code again
          </button>
        </form>
      )}

      {step === "reset" && (
        <form className="onboard-card" onSubmit={finishReset}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go("forgot")}>
            <ArrowLeft size={20} />
          </button>
          <h2>Choose a new password</h2>
          <p className="text-muted">If that account exists, a 6-digit code is on its way: to its email, or by text to its phone. Check your spam folder too.</p>
          <input className="input otp" aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="······" value={resetCode} onChange={(e) => setResetCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus />
          <label className="field">
            New password
            <PasswordInput value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="At least 8 characters" autoComplete="new-password" minLength={8} required />
          </label>
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy || resetCode.length !== 6 || newPassword.length < 8}>
            {busy ? "Saving…" : "Save and sign in"}
          </button>
        </form>
      )}

      {(step === "register" || step === "login") && (
        <form className="onboard-card" onSubmit={submit}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go("welcome")}>
            <ArrowLeft size={20} />
          </button>
          <h2>{step === "register" ? "Create your account" : "Welcome back"}</h2>
          {step === "register" && (
            <label className="field">
              Display name
              <input
                className="input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Amara Chen"
                autoComplete="name"
                maxLength={60}
                required
              />
            </label>
          )}
          <label className="field">
            {step === "register" ? "Email address" : "Username, email or phone number"}
            <input
              className="input"
              type="text"
              inputMode="email"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder={step === "register" ? "you@mail.com" : "amara.chen, you@mail.com or 0803 000 0000"}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={254}
              required
            />
          </label>
          <label className="field">
            Password
            <PasswordInput
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={step === "register" ? "At least 8 characters" : "Your password"}
              autoComplete={step === "register" ? "new-password" : "current-password"}
              minLength={step === "register" ? 8 : undefined}
              required
            />
          </label>
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 14 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary block" disabled={busy}>
            {busy ? (opening ? "Opening Royal Chat…" : step === "register" ? "Creating your account…" : "Signing you in…") : step === "register" ? "Create account" : "Log in"}
          </button>
          {busy && slow && (
            <small className="text-muted" role="status" style={{ textAlign: "center" }}>
              Still working. Your connection looks slow. Please keep this page open.
            </small>
          )}
          {step === "login" && (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={emailLoginCode}>
                Email me a sign-in code
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => go("phone")}>
                Sign in with a text-message code
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => go("forgot")}>
                Forgot password?
              </button>
            </>
          )}
        </form>
      )}
      <Scene3D />
    </main>
  );
}
