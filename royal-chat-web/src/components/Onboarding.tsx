"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera } from "lucide-react";

type Step = "welcome" | "phone" | "otp" | "profile";

// UI only: no SMS or account is created. Any 6 digits "verify".
export default function Onboarding() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [code, setCode] = useState("+234");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");

  const back = (to: Step) => (
    <button type="button" className="btn btn-ghost btn-icon" aria-label="Back" onClick={() => setStep(to)}>
      <ArrowLeft size={20} />
    </button>
  );

  return (
    <main className="onboard">
      {step === "welcome" && (
        <div className="onboard-card center">
          <div className="logo-mark" aria-hidden>
            R
          </div>
          <h1>Royal Chat</h1>
          <p className="text-muted">Messaging built for the world. Private, fast, and yours.</p>
          <button type="button" className="btn btn-primary block" onClick={() => setStep("phone")}>
            Create an account
          </button>
          <button type="button" className="btn btn-secondary block" onClick={() => router.push("/")}>
            I already have an account
          </button>
        </div>
      )}

      {step === "phone" && (
        <form
          className="onboard-card"
          onSubmit={(e) => {
            e.preventDefault();
            setStep("otp");
          }}
        >
          {back("welcome")}
          <h2>Enter your number</h2>
          <p className="text-muted">We&apos;ll send a verification code by SMS.</p>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              className="input"
              style={{ width: 84 }}
              aria-label="Country code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="tel"
            />
            <input
              className="input"
              aria-label="Phone number"
              placeholder="801 234 5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoFocus
            />
          </div>
          <button type="submit" className="btn btn-primary block" disabled={phone.replace(/\D/g, "").length < 6}>
            Send code
          </button>
        </form>
      )}

      {step === "otp" && (
        <form
          className="onboard-card"
          onSubmit={(e) => {
            e.preventDefault();
            setStep("profile");
          }}
        >
          {back("phone")}
          <h2>Verify your number</h2>
          <p className="text-muted">
            Enter the 6-digit code sent to {code} {phone}.
          </p>
          <input
            className="input otp"
            aria-label="Verification code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="······"
            value={otp}
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
            autoFocus
          />
          <p className="text-muted" style={{ fontSize: 13 }}>
            Resend code (0:42)
          </p>
          <button type="submit" className="btn btn-primary block" disabled={otp.length !== 6}>
            Verify
          </button>
        </form>
      )}

      {step === "profile" && (
        <form
          className="onboard-card"
          onSubmit={(e) => {
            e.preventDefault();
            router.push("/");
          }}
        >
          {back("otp")}
          <h2>Set up your profile</h2>
          <div className="avatar-upload" aria-hidden>
            <Camera size={26} />
          </div>
          <label className="field">
            Display name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Amara Chen" />
          </label>
          <label className="field">
            Username
            <input
              className="input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="@amara.chen"
            />
          </label>
          <label className="field">
            Email (optional)
            <input className="input" type="email" placeholder="name@email.com" />
          </label>
          <button type="submit" className="btn btn-primary block" disabled={!name.trim()}>
            Continue
          </button>
        </form>
      )}
    </main>
  );
}
