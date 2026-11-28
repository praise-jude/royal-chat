"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api";

type Step = "welcome" | "register" | "login";

export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
          <button type="button" className="btn btn-primary block" onClick={() => go("register")}>
            Create an account
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => go("login")}>
            I already have an account
          </button>
        </div>
      )}

      {step !== "welcome" && (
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
