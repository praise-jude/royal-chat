"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Clock, Copy, Crown, Plus, Share2, Trash2 } from "lucide-react";
import Avatar from "@/components/Avatar";
import MemberProfile from "@/components/MemberProfile";
import ProfileMedia from "@/components/ProfileMedia";
import VerifiedBadge from "@/components/VerifiedBadge";
import { LANGS, setLang, useLang } from "@/lib/i18n";
import { api, shortTime, timeLabel, type Person } from "@/lib/api";

type Settings = { sounds: boolean; previews: boolean; muteAll: boolean; quietOn: boolean; quietFrom: string; quietTo: string; tzOffset: number; fontSize: "small" | "normal" | "large"; callsFrom?: "everyone" | "friends" | "nobody"; videoCalls?: boolean };
type Rule = { when: string; reply: string };
export type FullMe = {
  id: string;
  username: string;
  displayName: string;
  about: string;
  birthday: string;
  gender: string;
  showBirthday: boolean;
  language: string;
  premium: boolean;
  premiumUntil: string | null;
  settings: Settings;
  autoReply: { mode: string; text: string; rules: Rule[] };
};

function useMe() {
  const [me, setMe] = useState<FullMe | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(async () => setMe((await api<{ user: FullMe }>("/me")).user), []);
  useEffect(() => {
    const t = setTimeout(() => void load().catch(() => {}), 0);
    return () => clearTimeout(t);
  }, [load]);
  const save = useCallback(async (patch: Record<string, unknown>, ok = "Saved.") => {
    setMsg("");
    try {
      const r = await api<{ user: FullMe }>("/me", { method: "PATCH", body: patch });
      setMe(r.user);
      setMsg(ok);
      return true;
    } catch (e) {
      setMsg((e as Error).message);
      return false;
    }
  }, []);
  return { me, msg, setMsg, save, load };
}

function Toggle({ label, sub, on, onChange }: { label: string; sub?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="setting-row">
      <div>
        <strong>{label}</strong>
        {sub && <small className="text-muted">{sub}</small>}
      </div>
      <div className="seg" role="group" aria-label={label}>
        {["On", "Off"].map((v) => (
          <button key={v} type="button" aria-pressed={on === (v === "On")} onClick={() => onChange(v === "On")}>
            {v}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Edit info: name, bio, birthday, gender, username. */
export function ProfileInfo() {
  const { me, msg, save } = useMe();
  const [f, setF] = useState({ displayName: "", about: "", birthday: "", gender: "", username: "" });
  useEffect(() => {
    if (!me) return;
    const t = setTimeout(() => setF({ displayName: me.displayName, about: me.about, birthday: me.birthday, gender: me.gender, username: me.username }), 0);
    return () => clearTimeout(t);
  }, [me]);
  if (!me) return <p className="text-muted">Loading…</p>;
  const today = new Date().toISOString().slice(0, 10);
  return (
    <form
      style={{ display: "grid", gap: 12, maxWidth: 520 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save(f, "Your info is saved.");
      }}
    >
      <p className="text-muted" style={{ margin: 0 }}>
        This is what other members see on your profile. To change your photo, pictures or profile song, tap your picture above the chat list.
      </p>
      {msg && <p role="status">{msg}</p>}
      <label>
        <span className="text-muted">Name</span>
        <input className="input" value={f.displayName} maxLength={60} onChange={(e) => setF({ ...f, displayName: e.target.value })} required />
      </label>
      <label>
        <span className="text-muted">Username</span>
        <input className="input" value={f.username} maxLength={30} autoCapitalize="none" spellCheck={false} onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase().replace(/^@/, "") })} />
      </label>
      <label>
        <span className="text-muted">Bio</span>
        <textarea className="input" rows={3} maxLength={140} placeholder="Tell people about yourself" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} />
        <small className="text-muted">{f.about.length}/140</small>
      </label>
      <label>
        <span className="text-muted">Birthday</span>
        <input className="input" type="date" max={today} min="1900-01-01" value={f.birthday} onChange={(e) => setF({ ...f, birthday: e.target.value })} />
      </label>
      <div>
        <span className="text-muted">Gender</span>
        <div className="seg" role="group" aria-label="Gender" style={{ marginTop: 6 }}>
          {[
            ["male", "♂ Male"],
            ["female", "♀ Female"],
          ].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={f.gender === v} onClick={() => setF({ ...f, gender: f.gender === v ? "" : v })}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <Toggle label="Show my birthday" sub="Friends and contacts see 🎂 on the day and the date on your profile (never your age)." on={me.showBirthday} onChange={(v) => void save({ showBirthday: v }, "Saved.")} />
      <button type="submit" className="btn btn-primary">
        Save my info
      </button>
    </form>
  );
}

/** Contacts: people I chat with, my friends and people I follow, A to Z. */
export function ContactsList() {
  const router = useRouter();
  const [list, setList] = useState<(Person & { about: string; online: boolean; friend: boolean; following: boolean })[] | null>(null);
  const [q, setQ] = useState("");
  const [profile, setProfile] = useState<string | null>(null);
  useEffect(() => {
    api<{ contacts: NonNullable<typeof list> }>("/contacts")
      .then((r) => setList(r.contacts))
      .catch(() => setList([]));
  }, []);
  const shown = (list ?? []).filter((c) => !q.trim() || c.displayName.toLowerCase().includes(q.toLowerCase()) || c.username.includes(q.toLowerCase()));
  const rows = shown.map((c, i) => ({ c, head: i === 0 || shown[i - 1].displayName[0]?.toUpperCase() !== c.displayName[0]?.toUpperCase() }));
  return (
    <>
      <p className="text-muted">Everyone you chat with, your friends and people you follow.</p>
      <input className="input" style={{ maxWidth: 420 }} aria-label="Search contacts" placeholder={`Search ${list?.length ?? ""} contacts`} value={q} onChange={(e) => setQ(e.target.value)} />
      {list?.length === 0 && <p className="text-muted">No contacts yet. Start a chat or follow someone and they&apos;ll appear here.</p>}
      <div style={{ maxWidth: 520, marginTop: 8 }}>
        {rows.map(({ c, head }) => {
          return (
            <div key={c.id}>
              {head && (
                <h4 className="text-muted" style={{ margin: "14px 0 2px" }}>
                  {c.displayName[0]?.toUpperCase() ?? "#"}
                </h4>
              )}
              <button type="button" className="row" onClick={() => setProfile(c.id)}>
                <Avatar name={c.displayName} size={42} online={c.online} userId={c.id} v={c.avatarV} />
                <span className="row-main">
                  <span className="row-top">
                    <span>
                      {c.displayName}
                      {c.verified && <VerifiedBadge />}
                    </span>
                  </span>
                  <span className="row-preview text-muted">
                    @{c.username}
                    {c.friend ? " · Friend" : ""}
                    {c.following ? " · Following" : ""}
                  </span>
                </span>
              </button>
            </div>
          );
        })}
      </div>
      {profile && (
        <MemberProfile
          userId={profile}
          onClose={() => setProfile(null)}
          onMessage={(username, text) => {
            void api<{ id: string }>("/conversations", { body: { username } }).then(({ id }) => {
              sessionStorage.setItem("royal-draft", JSON.stringify({ id, text: text ?? "" }));
              router.push("/");
            });
          }}
        />
      )}
    </>
  );
}

/** Notifications: sounds, previews, mute all, quiet hours. */
export function NotificationSettings() {
  const { me, msg, save } = useMe();
  const [perm, setPerm] = useState<string>(typeof Notification === "undefined" ? "unsupported" : Notification.permission);
  if (!me) return <p className="text-muted">Loading…</p>;
  const s = me.settings;
  const set = (p: Partial<Settings>) => void save({ settings: { ...p, tzOffset: -new Date().getTimezoneOffset() } }, "Saved.");
  return (
    <>
      <p className="text-muted">Choose how Royal Chat gets your attention.</p>
      {msg && <p role="status">{msg}</p>}
      {perm === "default" && (
        <button type="button" className="btn btn-secondary" onClick={() => Notification.requestPermission().then(setPerm)}>
          Allow notifications in this browser
        </button>
      )}
      {perm === "denied" && <p className="text-muted">Notifications are blocked in this browser. Allow them from the lock icon next to the address bar.</p>}
      <Toggle label="Message sounds" sub="A short beep for new messages while the app is open." on={s.sounds} onChange={(v) => set({ sounds: v })} />
      <Toggle label="Show message previews" sub="Off: notifications just say “New message”." on={s.previews} onChange={(v) => set({ previews: v })} />
      <Toggle label="Mute all notifications" sub="Calls still ring unless you also turn this on." on={s.muteAll} onChange={(v) => set({ muteAll: v })} />
      <Toggle label="Quiet hours" sub={s.quietOn ? `No message notifications from ${s.quietFrom} to ${s.quietTo}.` : "Pause message notifications at night."} on={s.quietOn} onChange={(v) => set({ quietOn: v })} />
      <h3 style={{ margin: "14px 0 4px" }}>Calls</h3>
      <Toggle label="Allow video calls" sub="Off: people can only voice-call you." on={s.videoCalls !== false} onChange={(v) => set({ videoCalls: v })} />
      <div className="setting-row" style={{ gap: 8, flexWrap: "wrap" }}>
        <span className="text-muted">Who can call me</span>
        {([["everyone", "Everyone"], ["friends", "Friends only"], ["nobody", "Nobody"]] as const).map(([v, label]) => (
          <button key={v} type="button" className="btn btn-secondary" aria-pressed={(s.callsFrom ?? "everyone") === v} style={(s.callsFrom ?? "everyone") === v ? { background: "rgba(111,140,255,.3)" } : undefined} onClick={() => set({ callsFrom: v })}>
            {label}
          </button>
        ))}
      </div>
      {s.quietOn && (
        <div className="setting-row" style={{ gap: 10 }}>
          <label>
            <span className="text-muted">From </span>
            <input className="input" type="time" value={s.quietFrom} onChange={(e) => e.target.value && set({ quietFrom: e.target.value })} />
          </label>
          <label>
            <span className="text-muted">To </span>
            <input className="input" type="time" value={s.quietTo} onChange={(e) => e.target.value && set({ quietTo: e.target.value })} />
          </label>
        </div>
      )}
    </>
  );
}

/** Chat settings: text size and message sounds. */
export function ChatSettings() {
  const { me, msg, save } = useMe();
  if (!me) return null;
  return (
    <>
      {msg && <p role="status">{msg}</p>}
      <div className="setting-row">
        <div>
          <strong>Text size</strong>
          <small className="text-muted">Size of messages in your chats.</small>
        </div>
        <div className="seg" role="group" aria-label="Text size">
          {(["small", "normal", "large"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={me.settings.fontSize === v} onClick={() => void save({ settings: { fontSize: v } }, "Saved. Open a chat to see it.")}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <Toggle label="Message sounds" sub="A short beep for new messages while the app is open." on={me.settings.sounds} onChange={(v) => void save({ settings: { sounds: v } })} />
    </>
  );
}

export function LanguageSettings() {
  const { save, msg } = useMe();
  const lang = useLang();
  return (
    <>
      <p className="text-muted">Menus, tabs and settings change language. Messages are never translated.</p>
      {msg && <p role="status">{msg}</p>}
      <div style={{ display: "grid", gap: 6, maxWidth: 380 }}>
        {LANGS.map((l) => (
          <button
            key={l.code}
            type="button"
            className="row"
            aria-pressed={lang === l.code}
            style={lang === l.code ? { background: "rgba(111,140,255,.2)" } : undefined}
            onClick={() => {
              setLang(l.code);
              void save({ language: l.code }, "Language changed.");
            }}
          >
            <span className="row-main">
              <span className="row-top">
                <span>{l.name}</span>
                {lang === l.code && <Check size={16} />}
              </span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-muted" style={{ marginTop: 12, fontSize: 13 }}>
        Hausa, Yorùbá, Igbo and Pidgin are first versions. Tell us what to fix.
      </p>
    </>
  );
}

/** Accounts: link more accounts and switch between them. */
export function AccountsSettings() {
  const [accts, setAccts] = useState<Person[]>([]);
  const [f, setF] = useState({ username: "", password: "" });
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    api<{ accounts: Person[] }>("/accounts")
      .then((r) => setAccts(r.accounts))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  async function switchTo(id: string) {
    try {
      await api("/accounts/switch", { body: { id } });
      window.location.assign("/");
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  return (
    <>
      <p className="text-muted">Add another account and switch between them without logging in again.</p>
      {msg && <p role="status">{msg}</p>}
      {accts.map((a) => (
        <div key={a.id} className="admin-user">
          <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <Avatar name={a.displayName} size={40} userId={a.id} v={a.avatarV} />
            <span>
              <strong>{a.displayName}</strong>
              <small className="text-muted" style={{ display: "block" }}>
                @{a.username}
              </small>
            </span>
          </span>
          <span style={{ display: "flex", gap: 6 }}>
            <button type="button" className="btn btn-primary" onClick={() => switchTo(a.id)}>
              Switch
            </button>
            <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${a.displayName}`} onClick={() => window.confirm(`Remove ${a.displayName} from this list?`) && api(`/accounts/${a.id}`, { method: "DELETE" }).then(load)}>
              <Trash2 size={15} />
            </button>
          </span>
        </div>
      ))}
      <h3 style={{ marginTop: 18 }}>Add account</h3>
      <form
        style={{ display: "grid", gap: 8, maxWidth: 380 }}
        onSubmit={(e) => {
          e.preventDefault();
          api("/accounts", { body: f })
            .then(() => {
              setF({ username: "", password: "" });
              setMsg("Account added. You can switch to it now.");
              load();
            })
            .catch((er) => setMsg((er as Error).message));
        }}
      >
        <input className="input" aria-label="Username or email" placeholder="Username or email of the other account" autoCapitalize="none" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required />
        <input className="input" aria-label="Password" type="password" placeholder="Its password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required />
        <button type="submit" className="btn btn-primary">
          <Plus size={16} /> Add account
        </button>
      </form>
      <p className="text-muted" style={{ fontSize: 13 }}>
        Accounts that only use a phone number need a password first (Privacy &amp; security → Password).
      </p>
    </>
  );
}

/** Royal Premium. */
export function PremiumSettings() {
  const [d, setD] = useState<{ premium: boolean; until: string | null; price: number; perks: string[]; coins: number } | null>(null);
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    api<NonNullable<typeof d>>("/premium")
      .then(setD)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  if (!d) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <div className="biz-card" style={{ maxWidth: 520, borderColor: "rgba(255,211,107,.4)", background: "linear-gradient(150deg, rgba(255,211,107,.18), rgba(255,255,255,.03))" }}>
        <h3 style={{ margin: 0 }}>
          <Crown size={20} style={{ color: "#ffd36b", verticalAlign: "-3px" }} /> Royal Premium
        </h3>
        {d.premium ? <strong style={{ color: "#ffd36b" }}>Active until {timeLabel(d.until!)}</strong> : <span className="text-muted">Get more out of Royal Chat.</span>}
        <ul style={{ margin: "6px 0 0", paddingLeft: 18, display: "grid", gap: 4 }}>
          {d.perks.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      </div>
      {msg && <p role="status">{msg}</p>}
      <p style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <span className="gift-coins">🪙 {d.coins} coins</span>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() =>
            api<{ coins: number }>("/premium", { body: { months: 1 } })
              .then(() => {
                setMsg(d.premium ? "Premium extended by 30 days." : "Welcome to Royal Premium! 👑");
                load();
              })
              .catch((e) => setMsg((e as Error).message))
          }
        >
          {d.premium ? "Add 30 days" : "Get Premium"} · {d.price} coins
        </button>
      </p>
      <p className="text-muted" style={{ fontSize: 13 }}>
        Premium is paid for with coins you earn (daily coins, gifts, invites). Card payments aren&apos;t available yet.
      </p>
    </>
  );
}

/** Auto-reply (AI chat automation). */
export function AutoReplySettings() {
  const { me, msg, save } = useMe();
  const [a, setA] = useState<FullMe["autoReply"]>({ mode: "off", text: "", rules: [] });
  useEffect(() => {
    if (!me) return;
    const t = setTimeout(() => setA(me.autoReply), 0);
    return () => clearTimeout(t);
  }, [me]);
  if (!me) return <p className="text-muted">Loading…</p>;
  const modes: [string, string, string][] = [
    ["off", "Off", "No automatic replies."],
    ["away", "Away message", "Sends your message once an hour to anyone who writes to you."],
    ["rules", "Smart rules 👑", "Replies depend on keywords in their message (Premium)."],
    ["ai", "AI reply 👑", "Claude writes a short, polite reply for you (Premium). Without the AI service connected on the server, your away message is sent instead."],
  ];
  return (
    <form
      style={{ display: "grid", gap: 10, maxWidth: 560 }}
      onSubmit={(e) => {
        e.preventDefault();
        void save({ autoReply: a }, "Auto-reply saved.");
      }}
    >
      <p className="text-muted" style={{ margin: 0 }}>
        Let Royal Chat answer for you when you&apos;re busy. It only replies in one-to-one chats that are not end-to-end encrypted, at most once an hour per chat, and marks the message “🤖 Auto-reply”.
      </p>
      {msg && <p role="status">{msg}</p>}
      <div style={{ display: "grid", gap: 6 }}>
        {modes.map(([v, l, sub]) => (
          <button key={v} type="button" className="row" aria-pressed={a.mode === v} style={a.mode === v ? { background: "rgba(111,140,255,.2)" } : undefined} onClick={() => setA({ ...a, mode: v })}>
            <span className="row-main">
              <span className="row-top">
                <span>{l}</span>
                {a.mode === v && <Check size={16} />}
              </span>
              <span className="row-preview text-muted" style={{ whiteSpace: "normal" }}>
                {sub}
              </span>
            </span>
          </button>
        ))}
      </div>
      {a.mode !== "off" && (
        <label>
          <span className="text-muted">{a.mode === "away" ? "Your away message" : "Fallback message"}</span>
          <textarea className="input" rows={3} maxLength={500} placeholder="Thanks for your message! I'm away right now and will reply as soon as I can." value={a.text} onChange={(e) => setA({ ...a, text: e.target.value })} />
        </label>
      )}
      {a.mode === "rules" && (
        <div style={{ display: "grid", gap: 8 }}>
          <strong>If their message contains…</strong>
          {a.rules.map((r, i) => (
            <div key={i} style={{ display: "grid", gap: 4, gridTemplateColumns: "1fr 2fr auto" }}>
              <input className="input" aria-label="Keyword" placeholder="price" maxLength={40} value={r.when} onChange={(e) => setA({ ...a, rules: a.rules.map((x, j) => (j === i ? { ...x, when: e.target.value } : x)) })} />
              <input className="input" aria-label="Reply" placeholder="Reply with…" maxLength={500} value={r.reply} onChange={(e) => setA({ ...a, rules: a.rules.map((x, j) => (j === i ? { ...x, reply: e.target.value } : x)) })} />
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Remove rule" onClick={() => setA({ ...a, rules: a.rules.filter((_, j) => j !== i) })}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {a.rules.length < 20 && (
            <button type="button" className="btn btn-secondary" onClick={() => setA({ ...a, rules: [...a.rules, { when: "", reply: "" }] })}>
              <Plus size={15} /> Add a rule
            </button>
          )}
        </div>
      )}
      <button type="submit" className="btn btn-primary">
        Save auto-reply
      </button>
      {!me.premium && (a.mode === "rules" || a.mode === "ai") && <p className="text-muted">Smart rules and AI replies need Royal Premium (Settings → Royal Premium).</p>}
    </form>
  );
}

/** Invite friends: your link, share buttons, and how many joined. */
export function InviteSettings() {
  const [d, setD] = useState<{ link: string; invited: number; earned: number; reward: number; cap: number } | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    api<NonNullable<typeof d>>("/invite")
      .then(setD)
      .catch(() => {});
  }, []);
  if (!d) return <p className="text-muted">Loading…</p>;
  const text = `Join me on Royal Chat! 👑 ${d.link}`;
  return (
    <>
      <p className="text-muted">
        Invite friends. When they sign up with your link you each get {d.reward} coins (up to {d.cap} friends).
      </p>
      <div className="biz-card" style={{ maxWidth: 520 }}>
        <small className="text-muted">Your invite link</small>
        <code style={{ wordBreak: "break-all", userSelect: "all" }}>{d.link}</code>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 6 }}>
          <button type="button" className="btn btn-primary" onClick={() => navigator.clipboard.writeText(d.link).then(() => setCopied(true))}>
            <Copy size={15} /> {copied ? "Copied!" : "Copy link"}
          </button>
          <a className="btn btn-secondary" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>
            WhatsApp
          </a>
          <a className="btn btn-secondary" href={`sms:?&body=${encodeURIComponent(text)}`}>
            SMS
          </a>
          <a className="btn btn-secondary" href={`mailto:?subject=${encodeURIComponent("Join me on Royal Chat")}&body=${encodeURIComponent(text)}`}>
            Email
          </a>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="btn btn-secondary" onClick={() => navigator.share({ title: "Royal Chat", text, url: d.link }).catch(() => {})}>
              <Share2 size={15} /> More…
            </button>
          )}
        </div>
      </div>
      <p>
        <b>{d.invited}</b> friend{d.invited === 1 ? "" : "s"} joined · <b>{d.earned}</b> coins earned
      </p>
    </>
  );
}

/** Scheduled messages: see and cancel what's waiting to be sent. */
export function ScheduledList() {
  const [items, setItems] = useState<{ id: number; body: string; at: string; status: string; error: string | null; chat: string }[] | null>(null);
  const load = useCallback(() => {
    api<{ scheduled: NonNullable<typeof items> }>("/scheduled")
      .then((r) => setItems(r.scheduled))
      .catch(() => setItems([]));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    const iv = setInterval(load, 20000);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
    };
  }, [load]);
  return (
    <>
      <p className="text-muted">Write a message in any chat, tap the clock next to send, and pick when it should go out. Messages in encrypted chats are encrypted before they are scheduled.</p>
      {items?.length === 0 && <p className="text-muted">Nothing scheduled.</p>}
      <div className="admin-table" style={{ maxWidth: 560 }}>
        {items?.map((s) => (
          <div key={s.id} className="admin-user">
            <div style={{ minWidth: 0 }}>
              <strong>
                <Clock size={14} style={{ verticalAlign: "-2px" }} /> To {s.chat}
              </strong>
              <small style={{ display: "block", whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{s.body}</small>
              <small className="text-muted">{s.status === "pending" ? `Sends ${timeLabel(s.at)}` : s.status === "sent" ? `Sent ${shortTime(s.at)}` : `Failed: ${s.error ?? "couldn't send"}`}</small>
            </div>
            {s.status === "pending" && (
              <button type="button" className="btn btn-ghost" onClick={() => api(`/scheduled/${s.id}`, { method: "DELETE" }).then(load)}>
                Cancel
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

type FeatureRow = { key: string; label: string; desc: string; min: number; enabled: boolean; unlocked: boolean };

/** My follower count and which features are open, with progress towards the locked ones. */
export function FeatureProgress() {
  const [d, setD] = useState<{ followers: number; gates: FeatureRow[] } | null>(null);
  useEffect(() => {
    api<NonNullable<typeof d>>("/me/features")
      .then(setD)
      .catch(() => {});
  }, []);
  if (!d) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <p className="text-muted">
        You have <b>{d.followers}</b> follower{d.followers === 1 ? "" : "s"}. Some features open automatically when you reach the number of followers set by the admins.
      </p>
      <div style={{ display: "grid", gap: 10, maxWidth: 560 }}>
        {d.gates.map((g) => {
          const pct = g.min ? Math.min(100, Math.round((d.followers / g.min) * 100)) : 100;
          return (
            <div key={g.key} className="biz-card">
              <strong>
                {g.unlocked ? "✅" : g.enabled ? "🔒" : "⛔"} {g.label}
              </strong>
              <small className="text-muted">{g.desc}</small>
              {g.unlocked ? (
                <small>Unlocked</small>
              ) : !g.enabled ? (
                <small>Switched off by the admins right now</small>
              ) : (
                <>
                  <div className="gate-bar" aria-hidden="true">
                    <i style={{ width: `${pct}%` }} />
                  </div>
                  <small>
                    {d.followers} / {g.min} followers · {g.min - d.followers} more to unlock
                  </small>
                </>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

type BList = { id: string; name: string; members: { id: string; username: string; displayName: string }[] };

/** Broadcast lists: one message sent privately to many people at once. */
export function BroadcastLists() {
  const [lists, setLists] = useState<BList[] | null>(null);
  const [contacts, setContacts] = useState<Person[]>([]);
  const [name, setName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    api<{ lists: BList[] }>("/broadcasts")
      .then((r) => setLists(r.lists))
      .catch(() => setLists([]));
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    api<{ contacts: Person[] }>("/contacts")
      .then((r) => setContacts(r.contacts))
      .catch(() => {});
    return () => clearTimeout(t);
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await api("/broadcasts", { body: { name, members: picked } });
      setName("");
      setPicked([]);
      load();
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  async function send(l: BList) {
    setMsg("");
    try {
      const r = await api<{ sent: number; skipped: number }>(`/broadcasts/${l.id}/send`, { body: { body: text[l.id] ?? "" } });
      setText({ ...text, [l.id]: "" });
      setMsg(`Sent to ${r.sent} ${r.sent === 1 ? "person" : "people"}${r.skipped ? ` (${r.skipped} skipped: blocked or in a secure chat)` : ""}.`);
    } catch (err) {
      setMsg((err as Error).message);
    }
  }
  return (
    <>
      <p className="text-muted">Send one message to many people. Each person gets it privately in their own chat with you, and replies come back there. They don&apos;t see who else is on the list.</p>
      {msg && <p role="status">{msg}</p>}
      <div style={{ display: "grid", gap: 12, maxWidth: 560 }}>
        {lists?.map((l) => (
          <div key={l.id} className="biz-card">
            <strong>
              {l.name} <span className="text-muted">· {l.members.length} people</span>
            </strong>
            <small className="text-muted">{l.members.map((m) => m.displayName.split(" ")[0]).join(", ")}</small>
            <div style={{ display: "flex", gap: 8 }}>
              <input className="input" style={{ flex: 1 }} aria-label={`Message for ${l.name}`} placeholder="Write a message…" maxLength={4000} value={text[l.id] ?? ""} onChange={(e) => setText({ ...text, [l.id]: e.target.value })} />
              <button type="button" className="btn btn-primary" disabled={!(text[l.id] ?? "").trim()} onClick={() => send(l)}>
                Send
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label={`Delete ${l.name}`} onClick={() => window.confirm(`Delete the list ${l.name}?`) && api(`/broadcasts/${l.id}`, { method: "DELETE" }).then(load)}>
                <Trash2 size={16} />
              </button>
            </div>
          </div>
        ))}
        <form onSubmit={create} className="biz-card">
          <strong>New list</strong>
          <input className="input" aria-label="List name" placeholder="List name (e.g. Customers)" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <div style={{ maxHeight: 200, overflowY: "auto", display: "grid", gap: 4 }}>
            {contacts.length === 0 && <small className="text-muted">Chat with or follow people first, then add them here.</small>}
            {contacts.map((c) => (
              <label key={c.id} className="check-row">
                <input type="checkbox" checked={picked.includes(c.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, c.id] : picked.filter((x) => x !== c.id))} /> {c.displayName} <small className="text-muted">@{c.username}</small>
              </label>
            ))}
          </div>
          <button type="submit" className="btn btn-primary" disabled={!name.trim() || picked.length === 0}>
            Create list ({picked.length})
          </button>
        </form>
      </div>
    </>
  );
}

/** Chat lock: a PIN that hides locked chats until you enter it. */
export function ChatLockSettings() {
  const [st, setSt] = useState<{ hasPin: boolean; unlocked: boolean } | null>(null);
  const [pin, setPin] = useState("");
  const [cur, setCur] = useState("");
  const [msg, setMsg] = useState("");
  const load = useCallback(() => {
    api<{ hasPin: boolean; unlocked: boolean }>("/me/chat-lock")
      .then(setSt)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      setPin("");
      setCur("");
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 8);
  if (!st) return <p className="text-muted">Loading…</p>;
  return (
    <>
      <p className="text-muted">Lock private chats behind a PIN. A locked chat shows “🔒 Locked chat” in your list and can&apos;t be opened until you enter the PIN. Lock a chat from its “…” menu.</p>
      {msg && <p role="status">{msg}</p>}
      <div className="biz-card" style={{ maxWidth: 420 }}>
        <strong>{st.hasPin ? "Change PIN" : "Set a chat PIN"}</strong>
        {st.hasPin && <input className="input" type="password" inputMode="numeric" placeholder="Current PIN" aria-label="Current PIN" value={cur} onChange={(e) => setCur(digits(e.target.value))} />}
        <input className="input" type="password" inputMode="numeric" placeholder="New PIN (4 to 8 digits)" aria-label="New PIN" value={pin} onChange={(e) => setPin(digits(e.target.value))} />
        <button type="button" className="btn btn-primary" disabled={pin.length < 4 || (st.hasPin && cur.length < 4)} onClick={() => run(() => api("/me/chat-lock", { method: "PUT", body: { pin, current: cur } }), "PIN saved.")}>
          Save PIN
        </button>
      </div>
      {st.hasPin && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 12 }}>
          {st.unlocked && (
            <button type="button" className="btn btn-secondary" onClick={() => run(() => api("/me/chat-lock/lock", { body: {} }), "Locked chats are hidden again.")}>
              Lock chats now
            </button>
          )}
          <button type="button" className="btn btn-ghost" disabled={cur.length < 4} onClick={() => window.confirm("Remove the PIN? All locked chats become normal chats.") && run(() => api("/me/chat-lock", { method: "DELETE", body: { pin: cur } }), "PIN removed.")}>
            Remove PIN (enter current PIN above)
          </button>
        </div>
      )}
      {st.hasPin && !st.unlocked && <p className="text-muted" style={{ marginTop: 8 }}>To change or remove the PIN, type the current PIN in the box above.</p>}
    </>
  );
}

type Plan = { key: string; name: string; description: string; kind: string; price: number; periodDays: number | null; buyable: boolean };
type Billing = {
  paymentsEnabled: boolean;
  products: Plan[];
  mine: { key: string; until: string | null }[];
  storage: { used: number; quota: number };
  business: { items: number; replies: number; pro: boolean };
  orders: { reference: string; name: string; amount: number; status: string; at: string; approved: boolean }[];
};
const naira = (n: number) => `₦${n.toLocaleString()}`;
const gb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`);

/** Plans & billing: buy Premium, Business Pro, storage and verification; see what you have. Paid through Paystack. */
export function BillingSettings() {
  const [d, setD] = useState<Billing | null>(null);
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const load = useCallback(() => {
    api<Billing>("/billing")
      .then(setD)
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    // Coming back from Paystack: confirm the payment and unlock the plan.
    const ref = new URLSearchParams(location.search).get("paid");
    if (ref) {
      api<{ status: string }>(`/billing/verify?reference=${encodeURIComponent(ref)}`)
        .then((r) => {
          setMsg(r.status === "paid" ? "Payment received. Your plan is active. Thank you! 🎉" : r.status === "pending" ? "Your payment is still processing. Refresh in a minute." : "The payment didn't go through. You weren't charged.");
          load();
        })
        .catch((e) => setMsg((e as Error).message));
      history.replaceState(null, "", location.pathname);
    }
    return () => clearTimeout(t);
  }, [load]);

  async function buy(p: Plan) {
    setMsg("");
    try {
      const r = await api<{ url: string }>("/billing/checkout", { body: { product: p.key, email: email || undefined } });
      window.location.assign(r.url);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  if (!d) return <p className="text-muted">Loading…</p>;
  const has = (k: string) => d.mine.find((m) => m.key === k);
  const pct = Math.min(100, Math.round((d.storage.used / d.storage.quota) * 100));
  return (
    <>
      <p className="text-muted">Everything essential (chats, calls, privacy) is free. Paid plans add extras. Payments are handled by Paystack; we never see your card.</p>
      {!d.paymentsEnabled && <p className="biz-card">Online payments aren&apos;t switched on yet, so plans can&apos;t be bought for now.</p>}
      {msg && <p role="status">{msg}</p>}

      <div className="biz-card" style={{ maxWidth: 560 }}>
        <strong>Cloud storage</strong>
        <div className="gate-bar" aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </div>
        <small className="text-muted">
          {gb(d.storage.used)} of {gb(d.storage.quota)} used
        </small>
        <small className="text-muted">
          Royal Business: {d.business.items} catalogue items and {d.business.replies} quick replies{d.business.pro ? " (Pro)" : " (free)"}
        </small>
      </div>

      <div style={{ display: "grid", gap: 10, maxWidth: 560, marginTop: 12 }}>
        {d.paymentsEnabled && d.products.some((p) => p.buyable) && !d.orders.length && <input className="input" type="email" placeholder="Email for your receipt (only if your account has none)" aria-label="Email for receipt" value={email} onChange={(e) => setEmail(e.target.value)} />}
        {d.products.map((p) => {
          const active = has(p.key);
          return (
            <div key={p.key} className="biz-card" style={{ opacity: p.buyable || active ? 1 : 0.65 }}>
              <strong>
                {p.name} {p.buyable && <span className="text-muted">· {naira(p.price)}{p.periodDays ? (p.periodDays >= 365 ? " / year" : " / month") : " one-time"}</span>}
              </strong>
              <small className="text-muted">{p.description}</small>
              {active && <small>✅ Active{active.until ? ` until ${new Date(active.until).toLocaleDateString()}` : ""}</small>}
              {p.buyable ? (
                <button type="button" className="btn btn-primary" disabled={!d.paymentsEnabled} onClick={() => buy(p)}>
                  {active && p.kind === "subscription" ? "Renew" : "Buy"} {naira(p.price)}
                </button>
              ) : (
                <small className="text-muted">Coming soon</small>
              )}
            </div>
          );
        })}
      </div>

      {d.orders.length > 0 && (
        <>
          <h3 style={{ marginTop: 20 }}>Recent payments</h3>
          {d.orders.map((o) => (
            <p key={o.reference} className="text-muted" style={{ margin: "2px 0" }}>
              {shortTime(o.at)} · {o.name} · {naira(o.amount)} · {o.status}
              {o.name === "Verified Business" && o.status === "paid" ? (o.approved ? " (verified ✔)" : " (under review)") : ""}
            </p>
          ))}
        </>
      )}
    </>
  );
}

/** Attach an email address to the account (proved with a code we email), so it can be used to sign in and to reset the password. */
export function EmailSettings() {
  const [now, setNow] = useState<{ emailHint: string | null; emailVerified: boolean } | null>(null);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"idle" | "code">("idle");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api<{ user: { emailHint: string | null; emailVerified: boolean } }>("/me")
      .then((r) => setNow(r.user))
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function send() {
    setBusy(true);
    setMsg("");
    try {
      await api("/me/email/start", { body: { email } });
      setStep("code");
      setMsg("We sent a 6-digit code to that address. Check your spam folder too.");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }
  async function verify() {
    setBusy(true);
    setMsg("");
    try {
      await api("/me/email/verify", { body: { email, code } });
      setStep("idle");
      setEmail("");
      setCode("");
      setMsg("Email verified and saved. You can now sign in with it.");
      load();
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="biz-card" style={{ maxWidth: 520, marginTop: 16 }}>
      <strong>Email address</strong>
      <small className="text-muted">
        {now?.emailHint ? `On your account: ${now.emailHint}${now.emailVerified ? " (verified)" : " (not verified)"}` : "No email on this account yet."} An email lets you sign in with it and reset your password.
      </small>
      {msg && <p role="status">{msg}</p>}
      {step === "idle" ? (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="input" style={{ flex: 1, minWidth: 200 }} type="email" inputMode="email" autoComplete="email" aria-label="New email address" placeholder="you@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="button" className="btn btn-primary" disabled={busy || !email.includes("@")} onClick={send}>
            {now?.emailHint ? "Change email" : "Add email"}
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="input otp" style={{ maxWidth: 180 }} aria-label="Verification code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="······" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} autoFocus />
          <button type="button" className="btn btn-primary" disabled={busy || code.length !== 6} onClick={verify}>
            Verify
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => { setStep("idle"); setMsg(""); }}>
            Use a different email
          </button>
        </div>
      )}
    </div>
  );
}

/** Profile pictures and the profile song, right inside Edit info so they are easy to find. */
export function MyProfileMedia() {
  const [id, setId] = useState("");
  useEffect(() => {
    api<{ user: { id: string } }>("/me")
      .then((r) => setId(r.user.id))
      .catch(() => {});
  }, []);
  if (!id) return null;
  return (
    <div style={{ maxWidth: 520, marginTop: 16 }}>
      <h3 style={{ margin: "0 0 4px" }}>Pictures &amp; profile song</h3>
      <p className="text-muted" style={{ marginTop: 0 }}>
        Add up to 12 pictures and one song (MP3, M4A, AAC, OGG or WAV, up to 8 MB). People who open your profile can play your song.
      </p>
      <ProfileMedia userId={id} />
    </div>
  );
}
