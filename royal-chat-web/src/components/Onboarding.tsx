"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";

type Step = "welcome" | "register" | "login" | "phone" | "code";

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [needsName, setNeedsName] = useState(false);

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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(step === "register" ? "/auth/register" : "/auth/login", {
        body: step === "register" ? { username, displayName, password } : { username, password },
      });
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const go = (s: Step) => {
    setStep(s);
    setError("");
  };

  return (
    <main className="onboard">
      {step === "welcome" && (
        <div className="onboard-card center">
          <div className="logo-mark" aria-hidden>
            R
          </div>
          <h1>Royal Chat</h1>
          <p className="text-muted">Messaging built for the world. Private, fast, and yours.</p>
          <button type="button" className="btn btn-primary block" onClick={() => go("phone")}>
            Sign up with phone number
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => go("register")}>
            Create an account with a username
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => go("login")}>
            I already have an account
          </button>
        </div>
      )}

      {step === "phone" && (
        <form className="onboard-card" onSubmit={sendCode}>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => go("welcome")}>
            <ArrowLeft size={20} />
          </button>
          <h2>Enter your number</h2>
          <p className="text-muted">We&apos;ll text you a verification code. Include your country code, or start with 0 for a Nigerian number.</p>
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
            Username
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="amara.chen"
              autoComplete="username"
              autoCapitalize="none"
              maxLength={30}
              required
            />
          </label>
          <label className="field">
            Password
            <input
              className="input"
              type="password"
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
            {busy ? "Please wait…" : step === "register" ? "Create account" : "Log in"}
          </button>
        </form>
      )}
    </main>
  );
}
