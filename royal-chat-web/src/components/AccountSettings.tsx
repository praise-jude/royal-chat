"use client";

import { useCallback, useEffect, useState } from "react";
import PasswordInput from "@/components/PasswordInput";
import { api, shortTime, type Me } from "@/lib/api";

type Profile = Me & { phoneHint: string | null; hasPassword: boolean; readReceipts: boolean; showLastSeen: boolean; findable: boolean };
type Session = { id: string; device: string; since: string; current: boolean };

function Seg({ label, options, value, onChange }: { label: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map((v) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {v}
        </button>
      ))}
    </div>
  );
}

function Row({ title, sub, children }: { title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <div className="setting-row">
      <div>
        <strong>{title}</strong>
        {sub && <small className="text-muted">{sub}</small>}
      </div>
      {children}
    </div>
  );
}

/** Real privacy and security settings: receipts, last seen, recovery phone, password, blocked people, signed-in devices. */
export default function AccountSettings() {
  const [me, setMe] = useState<Profile | null>(null);
  const [blocked, setBlocked] = useState<Me[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [msg, setMsg] = useState("");
  const [pw, setPw] = useState({ current: "", next: "" });
  const [showPw, setShowPw] = useState(false);
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [phoneStep, setPhoneStep] = useState<"idle" | "number" | "code">("idle");

  const load = useCallback(async () => {
    const [m, b, s] = await Promise.all([api<{ user: Profile }>("/me"), api<{ blocked: Me[] }>("/blocks"), api<{ sessions: Session[] }>("/sessions")]);
    setMe(m.user);
    setBlocked(b.blocked);
    setSessions(s.sessions);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load().catch(() => {}), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok = "Saved.") {
    setMsg("");
    try {
      await fn();
      await load();
      setMsg(ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const patch = (body: Record<string, unknown>) => run(() => api("/me", { method: "PATCH", body }), "");

  if (!me) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <p className="text-muted">Control who can see your activity and how your account is protected.</p>
      {msg && <p role="status">{msg}</p>}
      <p className="text-muted" style={{ fontSize: 13 }}>
        🛡️ Safety: to keep Royal Chat respectful, content we can read (chats that are not end-to-end encrypted, statuses, live chat and public profiles) is checked automatically for abuse and threats, and flagged items are reviewed by our team. Chats you turn end-to-end encryption on for can&apos;t be read by anyone but you and the people in them.
      </p>
      <Row title="Read receipts" sub={me.readReceipts ? "On" : "Off. You won't send blue ticks either."}>
        <Seg label="Read receipts" options={["On", "Off"]} value={me.readReceipts ? "On" : "Off"} onChange={(v) => patch({ readReceipts: v === "On" })} />
      </Row>
      <Row title="Last seen & online" sub={me.showLastSeen ? "Everyone" : "Nobody"}>
        <Seg label="Last seen" options={["Everyone", "Nobody"]} value={me.showLastSeen ? "Everyone" : "Nobody"} onChange={(v) => patch({ showLastSeen: v === "Everyone" })} />
      </Row>

      <Row title="Find me by phone or email" sub={me.findable ? "People who know your exact number or email can find and message you." : "Off. People can still find you by username."}>
        <Seg label="Find me by phone or email" options={["On", "Off"]} value={me.findable ? "On" : "Off"} onChange={(v) => patch({ findable: v === "On" })} />
      </Row>

      <Row title="Recovery phone" sub={me.phoneHint ? `${me.phoneHint}. Used to reset your password.` : "Add a number so you can reset your password if you forget it."}>
        {phoneStep === "idle" && (
          <button type="button" className="btn btn-secondary" onClick={() => setPhoneStep("number")}>
            {me.phoneHint ? "Change" : "Add"}
          </button>
        )}
      </Row>
      {phoneStep === "number" && (
        <form
          className="setting-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => api("/me/phone/start", { body: { phone } }).then(() => setPhoneStep("code")), "Code sent.");
          }}
        >
          <input className="input" aria-label="Phone number" type="tel" placeholder="+234 801 234 5678" value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <button className="btn btn-primary" type="submit">
            Send code
          </button>
        </form>
      )}
      {phoneStep === "code" && (
        <form
          className="setting-row"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => api("/me/phone/verify", { body: { phone, code } }).then(() => { setPhoneStep("idle"); setCode(""); }), "Phone number saved.");
          }}
        >
          <input className="input otp" aria-label="Verification code" inputMode="numeric" maxLength={6} placeholder="······" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} />
          <button className="btn btn-primary" type="submit" disabled={code.length !== 6}>
            Verify
          </button>
        </form>
      )}

      <Row title="Password" sub={me.hasPassword ? "Change your password. Other devices will be signed out." : "You signed up with your phone. Set a password if you want one."}>
        <button type="button" className="btn btn-secondary" onClick={() => setShowPw((v) => !v)}>
          {me.hasPassword ? "Change" : "Set"}
        </button>
      </Row>
      {showPw && (
        <form
          className="setting-row"
          style={{ display: "grid", gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => api("/me/password", { body: { current: pw.current, password: pw.next } }).then(() => { setPw({ current: "", next: "" }); setShowPw(false); }), "Password updated.");
          }}
        >
          {me.hasPassword && <PasswordInput aria-label="Current password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} required />}
          <PasswordInput aria-label="New password" placeholder="New password (8+ characters)" autoComplete="new-password" minLength={8} value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} required />
          <button className="btn btn-primary" type="submit">
            Save password
          </button>
        </form>
      )}

      <Row title="Blocked contacts" sub={blocked.length ? `${blocked.length} blocked` : "No one blocked. Block someone from a chat's ··· menu."} />
      {blocked.map((b) => (
        <Row key={b.id} title={b.displayName} sub={`@${b.username}`}>
          <button type="button" className="btn btn-ghost" onClick={() => run(() => api(`/blocks/${b.id}`, { method: "DELETE" }), "Unblocked.")}>
            Unblock
          </button>
        </Row>
      ))}

      <Row title="Active sessions" sub="Where you're signed in">
        {sessions.length > 1 && (
          <button type="button" className="btn btn-ghost" onClick={() => run(() => api("/sessions", { method: "DELETE" }), "Signed out of other devices.")}>
            Sign out others
          </button>
        )}
      </Row>
      {sessions.map((s) => (
        <Row key={s.id} title={s.device} sub={`${s.current ? "This device · " : ""}since ${shortTime(s.since)}`}>
          {!s.current && (
            <button type="button" className="btn btn-ghost" onClick={() => run(() => api(`/sessions/${encodeURIComponent(s.id)}`, { method: "DELETE" }), "Signed out.")}>
              Sign out
            </button>
          )}
        </Row>
      ))}
    </>
  );
}
