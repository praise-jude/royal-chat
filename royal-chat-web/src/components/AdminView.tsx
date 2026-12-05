"use client";

import { useCallback, useEffect, useState } from "react";
import AdminLiveAssets from "@/components/AdminLiveAssets";
import VerifiedBadge from "@/components/VerifiedBadge";
import { BadgeCheck, Ban, Coins, LogOut, Megaphone, Radio, ShieldCheck, Trash2, UserCheck } from "lucide-react";
import { api, shortTime } from "@/lib/api";
import SafetyCentre from "@/components/SafetyCentre";

type Stats = {
  users: Record<string, number>;
  messages: Record<string, number>;
  gifts: Record<string, number>;
  reports: { open: number };
  wallets: { circulating: number };
  extra: Record<string, number>;
  flags: { open: number; today: number };
  offenders: { id: string; username: string; name: string; count: number }[];
  lives: number;
  growth: { day: string; n: number }[];
};
type AUser = { id: string; username: string; displayName: string; email: string | null; phone: string | null; verified: boolean; suspended: boolean; isAdmin: boolean; createdAt: string; lastSeen: string | null; coins: number; messages: number; followers: number; openReports: number };
type Report = { id: number; reason: string; details: string | null; status: string; at: string; target: { id: string; username: string; name: string; suspended: boolean }; reporter: { username: string; name: string }; totalAgainst: number };
type Flag = { id: number; urgent?: boolean; hidden?: boolean; action?: string; source: string; excerpt: string; terms: string[]; status: string; category?: string; severity?: number; score?: number; note?: string | null; at: string; user: { id: string; username: string; name: string; suspended: boolean }; thisWeek: number };
type ALive = { id: string; title: string; visibility?: string; host: { id: string; name: string }; viewers: number; startedAt: number; coins: number };
type LiveAdmin = { stats: { activeLives: number; activeCalls: number; liveViewers: number; sessionsToday: number; sessionsMonth: number; viewersToday: number; stoppedMonth: number; openReports: number }; health: { signaling: string; turn: boolean; provider: string }; reports: { id: number; reason: string; details: string | null; at: string; hostId: string; hostName: string; reporter: string }[] };

const TABS = ["Overview", "Members", "Flagged", "Safety Centre", "Lives", "Live assets", "Features", "Pricing", "Revenue", "Reports", "Announce", "Activity log"] as const;
type Tab = (typeof TABS)[number];

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="admin-stat">
      <small className="text-muted">{label}</small>
      <strong>{value}</strong>
      {sub && <small className="text-muted">{sub}</small>}
    </div>
  );
}

/** Admin control center: stats, members, live rooms, reports, announcements and an activity log. Admins only. */
export default function AdminView() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>("Overview");
  const [stats, setStats] = useState<Stats | null>(null);
  const [users, setUsers] = useState<AUser[]>([]);
  const [q, setQ] = useState("");
  const [lives, setLives] = useState<ALive[]>([]);
  const [liveAdmin, setLiveAdmin] = useState<LiveAdmin | null>(null);
  const [reports, setReports] = useState<Report[]>([]);
  const [rstatus, setRstatus] = useState("open");
  const [ann, setAnn] = useState<{ id: number; title: string; body: string; at: string }[]>([]);
  const [annForm, setAnnForm] = useState({ title: "", body: "" });
  const [log, setLog] = useState<{ id: number; action: string; detail: string | null; at: string; admin: string | null; target: string | null }[]>([]);
  const [flags, setFlags] = useState<Flag[]>([]);
  const [fstatus, setFstatus] = useState("open");
  const [minSev, setMinSev] = useState(1);
  const [gi, setGi] = useState<{ daily: { day: string; scanned: number; flagged: number }[]; categories: { category: string; n: number }[]; openBySeverity: Record<string, number>; learnedQuiet: { term: string; confirmed: number; dismissed: number }[]; settings: { autoSuspend: boolean; threshold: number } } | null>(null);
  const [feats, setFeats] = useState<{ key: string; label: string; desc: string; min: number; enabled: boolean }[]>([]);
  const [prods, setProds] = useState<{ key: string; name: string; kind: string; price: number; enabled: boolean; available: boolean }[]>([]);
  const [rev, setRev] = useState<{ totals: { allTime: number; last30: number; pending: number; failed: number }; byProduct: { name: string; orders: number; naira: number }[]; recent: { id: string; naira: number; at: string; product: string; user: string }[]; verifications: { orderId: string; user: string; at: string }[] } | null>(null);
  const [msg, setMsg] = useState("");

  const guard = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    try {
      const r = await fn();
      setAllowed(true);
      return r;
    } catch (e) {
      if ((e as { status?: number }).status === 403) setAllowed(false);
      else setMsg((e as Error).message);
      return null;
    }
  }, []);

  const loadStats = useCallback(async () => setStats(await guard(() => api<Stats>("/admin/stats"))), [guard]);
  const loadUsers = useCallback(async () => {
    const r = await guard(() => api<{ users: AUser[] }>(`/admin/users?q=${encodeURIComponent(q.trim())}`));
    if (r) setUsers(r.users);
  }, [guard, q]);
  const loadLives = useCallback(async () => {
    const r = await guard(() => api<{ lives: ALive[] } & LiveAdmin>("/admin/lives"));
    if (r) {
      setLives(r.lives);
      setLiveAdmin(r);
    }
  }, [guard]);
  const loadReports = useCallback(async () => {
    const r = await guard(() => api<{ reports: Report[] }>(`/admin/reports?status=${rstatus}`));
    if (r) setReports(r.reports);
  }, [guard, rstatus]);

  const loadFlags = useCallback(async () => {
    const f = await guard(() => api<{ flags: Flag[] }>(`/admin/flags?status=${fstatus}&min=${minSev}`));
    void guard(() => api<NonNullable<typeof gi>>("/admin/guard")).then((g) => g && setGi(g));
    if (f) setFlags(f.flags);
  }, [guard, fstatus, minSev]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "Flagged") void loadFlags();
      if (tab === "Overview") void loadStats();
      if (tab === "Members") void loadUsers();
      if (tab === "Lives") void loadLives();
      if (tab === "Reports") void loadReports();
      if (tab === "Pricing") void guard(() => api<{ products: typeof prods }>("/admin/products")).then((r) => r && setProds(r.products));
      if (tab === "Revenue") void guard(() => api<NonNullable<typeof rev>>("/admin/revenue")).then((r) => r && setRev(r));
      if (tab === "Features") void guard(() => api<{ features: typeof feats }>("/admin/features")).then((r) => r && setFeats(r.features));
      if (tab === "Announce") void guard(() => api<{ announcements: typeof ann }>("/admin/announcements")).then((r) => r && setAnn(r.announcements));
      if (tab === "Activity log") void guard(() => api<{ log: typeof log }>("/admin/log")).then((r) => r && setLog(r.log));
    }, tab === "Members" ? 250 : 0);
    const iv = tab === "Overview" || tab === "Lives" ? setInterval(() => (tab === "Overview" ? void loadStats() : void loadLives()), 8000) : undefined;
    return () => {
      clearTimeout(t);
      if (iv) clearInterval(iv);
    };
  }, [tab, loadStats, loadUsers, loadLives, loadReports, loadFlags, guard, minSev]);

  async function act(fn: () => Promise<unknown>, ok: string, reload: () => Promise<void>) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      await reload();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const patch = (u: AUser, body: Record<string, unknown>, ok: string) => act(() => api(`/admin/users/${u.id}`, { method: "PATCH", body }), ok, loadUsers);

  if (allowed === false)
    return (
      <div className="live-page">
        <h2>Admin</h2>
        <p className="text-muted">This area is for administrators only.</p>
      </div>
    );

  const max = Math.max(1, ...(stats?.growth.map((g) => g.n) ?? [1]));
  return (
    <div className="admin-page">
      <header style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <ShieldCheck size={26} />
        <h2 style={{ margin: 0 }}>Admin control center</h2>
      </header>
      <nav className="admin-tabs" aria-label="Admin sections">
        {TABS.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => { setTab(t); setMsg(""); }}>
            {t}
            {t === "Reports" && stats && stats.reports.open > 0 ? ` (${stats.reports.open})` : ""}
            {t === "Flagged" && stats && stats.flags.open > 0 ? ` (${stats.flags.open})` : ""}
          </button>
        ))}
      </nav>
      {msg && <p role="status" className="text-muted">{msg}</p>}

      {tab === "Overview" && stats && (
        <>
          <div className="admin-stats">
            <Stat label="Members" value={stats.users.total} sub={`+${stats.users.today} today · +${stats.users.week} this week`} />
            <Stat label="Online now" value={stats.users.online} sub={`${stats.users.active_day} active today`} />
            <Stat label="Messages today" value={stats.messages.today} sub={`${stats.messages.total} in total`} />
            <Stat label="Live now" value={stats.lives} sub={`${stats.extra.statuses_today} statuses today`} />
            <Stat label="Gifts today" value={stats.gifts.today} sub={`${stats.gifts.coins_today} coins spent`} />
            <Stat label="Coins in wallets" value={stats.wallets.circulating} sub={`${stats.extra.follows} follows`} />
            <Stat label="Open reports" value={stats.reports.open} sub={`${stats.users.suspended} suspended`} />
            <Stat label="Flagged for abuse" value={stats.flags.open} sub={`${stats.flags.today} in the last day`} />
            <Stat label="Verified / groups" value={`${stats.users.verified} / ${stats.extra.groups}`} />
          </div>
          {stats.offenders.length > 0 && (
            <>
              <h3>Most flagged this week</h3>
              <div className="admin-table">
                {stats.offenders.map((o) => (
                  <div key={o.id} className="admin-user">
                    <strong>
                      {o.name} <span className="text-muted">@{o.username}</span>
                    </strong>
                    <span>⚠ {o.count} flagged</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <h3>New members, last 14 days</h3>
          <div className="admin-chart" role="img" aria-label="New members per day">
            {stats.growth.map((g) => (
              <div key={g.day} title={`${g.day}: ${g.n}`}>
                <i style={{ height: `${Math.max(4, (g.n / max) * 100)}%` }} />
                <small>{g.day.slice(4)}</small>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "Members" && (
        <>
          <input className="input" aria-label="Search members" placeholder="Search by name, username, email or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="admin-table">
            {users.map((u) => (
              <div key={u.id} className="admin-user">
                <div style={{ minWidth: 0 }}>
                  <strong>
                    {u.displayName} {u.verified && <VerifiedBadge size={16} />} {u.isAdmin && <span className="role-tag">Admin</span>} {u.suspended && <span className="role-tag" style={{ background: "#ff3b4e" }}>Suspended</span>}
                  </strong>
                  <small className="text-muted" style={{ display: "block", wordBreak: "break-all" }}>
                    @{u.username}
                    {u.email ? ` · ${u.email}` : ""}
                    {u.phone ? ` · ${u.phone}` : ""}
                  </small>
                  <small className="text-muted" style={{ display: "block" }}>
                    Joined {shortTime(u.createdAt)} · seen {u.lastSeen ? shortTime(u.lastSeen) : "never"} · {u.messages} msgs · {u.followers} followers · 🪙 {u.coins}
                    {u.openReports > 0 ? ` · ⚠ ${u.openReports} open report${u.openReports > 1 ? "s" : ""}` : ""}
                  </small>
                </div>
                <div className="admin-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => patch(u, { verified: !u.verified }, u.verified ? "Tick removed." : "Verified tick given.")}>
                    <BadgeCheck size={14} /> {u.verified ? "Remove tick" : "Verify"}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => patch(u, { suspended: !u.suspended }, u.suspended ? "Account restored." : "Account suspended and signed out.")}>
                    {u.suspended ? <UserCheck size={14} /> : <Ban size={14} />} {u.suspended ? "Restore" : "Suspend"}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => patch(u, { isAdmin: !u.isAdmin }, u.isAdmin ? "Admin access removed." : "Now an admin.")}>
                    <ShieldCheck size={14} /> {u.isAdmin ? "Remove admin" : "Make admin"}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => { const n = window.prompt(`Coins to give ${u.displayName} (use a minus to take away):`, "100"); if (n) void patch(u, { coins: Number(n) }, "Coins updated."); }}>
                    <Coins size={14} /> Coins
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/users/${u.id}/signout`, { body: {} }), "Signed out of all devices.", loadUsers)}>
                    <LogOut size={14} /> Sign out
                  </button>
                  <button type="button" className="btn btn-ghost" style={{ color: "var(--danger)" }} onClick={() => { if (window.confirm(`Delete ${u.displayName} (@${u.username}) and everything they own? This cannot be undone.`)) void act(() => api(`/admin/users/${u.id}`, { method: "DELETE" }), "Member deleted.", loadUsers); }}>
                    <Trash2 size={14} /> Delete
                  </button>
                </div>
              </div>
            ))}
            {users.length === 0 && <p className="text-muted">No members found.</p>}
          </div>
        </>
      )}

      {tab === "Flagged" && (
        <>
          <p className="text-muted" style={{ margin: 0 }}>
            Public content (statuses, live chat, profiles, community posts and business listings) is checked automatically for foul language, insults and threats. Matches wait here for you to review. Private chats are never scanned by the server, only reviewed when a member reports a message. Urgent items (threats, self-harm talk) are at the top.
          </p>
          {gi && (
            <div className="biz-card" style={{ maxWidth: 760 }}>
              <strong>🛡️ Royal Guard (automatic screening)</strong>
              <small className="text-muted">
                Today: screened {gi.daily.find((d) => d.day.slice(0, 10) === new Date().toISOString().slice(0, 10))?.scanned ?? 0} messages and posts, flagged {gi.daily.find((d) => d.day.slice(0, 10) === new Date().toISOString().slice(0, 10))?.flagged ?? 0}. Waiting for you: {gi.openBySeverity["3"] ?? 0} serious · {gi.openBySeverity["2"] ?? 0} medium · {gi.openBySeverity["1"] ?? 0} mild. Last 7 days by type: {gi.categories.map((c) => `${c.category} ${c.n}`).join(", ") || "nothing"}.
              </small>
              <small className="text-muted">It learns from you: tap “Not abuse” on a mild word enough times and it stops flagging it{gi.learnedQuiet.length ? ` (learned so far: ${gi.learnedQuiet.map((l) => l.term).join(", ")})` : ""}. Threats, hate and self-harm talk are never switched off.</small>
              <label className="check-row">
                <input type="checkbox" checked={gi.settings.autoSuspend} onChange={(e) => act(() => api("/admin/guard", { method: "PUT", body: { autoSuspend: e.target.checked, threshold: gi.settings.threshold } }), e.target.checked ? "Auto-suspend is on." : "Auto-suspend is off.", loadFlags)} />
                <span>
                  Automatically suspend a member after{" "}
                  <input className="input" type="number" min={1} max={20} style={{ width: 64, display: "inline-block" }} aria-label="Serious flags before suspension" value={gi.settings.threshold} onChange={(e) => setGi({ ...gi, settings: { ...gi.settings, threshold: Math.max(1, Math.min(20, Number(e.target.value) || 3)) } })} onBlur={() => act(() => api("/admin/guard", { method: "PUT", body: gi.settings }), "Saved.", loadFlags)} />{" "}
                  serious flags in 24 hours (you can restore them from Members)
                </span>
              </label>
            </div>
          )}
          <div className="seg" role="group" aria-label="Minimum severity">
            {[[1, "All"], [2, "Medium+"], [3, "Serious only"]].map(([v, l]) => (
              <button key={String(v)} type="button" aria-pressed={minSev === v} onClick={() => setMinSev(v as number)}>
                {l}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Flag status">
            {["open", "reviewed", "dismissed", "all"].map((s) => (
              <button key={s} type="button" aria-pressed={fstatus === s} onClick={() => setFstatus(s)}>
                {s}
              </button>
            ))}
          </div>
          <div className="admin-table">
            {flags.length === 0 && <p className="text-muted">Nothing flagged here.</p>}
            {flags.map((f) => (
              <div key={f.id} className="admin-user">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <strong>
                    {f.user.name} <span className="text-muted">@{f.user.username}</span> {f.user.suspended && <span className="role-tag" style={{ background: "#ff3b4e" }}>Suspended</span>}{" "}
                    {f.urgent && <span className="role-tag" style={{ background: "#ff3b4e" }}>🚨 Urgent</span>}{" "}
                    {f.hidden && <span className="role-tag" style={{ background: "#6b3fa0" }}>Hidden</span>}{" "}
                    <span className="role-tag" style={{ background: f.severity === 3 ? "#ff3b4e" : f.severity === 2 ? "#e08a1e" : "#5b6bb3" }}>{f.severity === 3 ? "Serious" : f.severity === 2 ? "Medium" : "Mild"} · {f.category ?? "profanity"}</span>
                  </strong>
                  <small style={{ display: "block", whiteSpace: "pre-wrap", wordBreak: "break-word", margin: "4px 0" }}>“{f.excerpt}”</small>
                  <small className="text-muted" style={{ display: "block" }}>
                    {f.source} · matched: <b style={{ color: "#ff9aa5" }}>{f.terms.join(", ")}</b>{f.note ? ` (${f.note})` : ""} · score {f.score ?? 0} · {shortTime(f.at)} · {f.thisWeek} flag{f.thisWeek === 1 ? "" : "s"} this week
                  </small>
                </div>
                <div className="admin-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => act(() => api(`/admin/flags/${f.id}`, { method: "PATCH", body: { status: "reviewed", warn: true } }), "Warning sent.", loadFlags)}>
                    Warn
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => act(async () => { await api(`/admin/users/${f.user.id}`, { method: "PATCH", body: { suspended: !f.user.suspended } }); await api(`/admin/flags/${f.id}`, { method: "PATCH", body: { status: "reviewed" } }); }, f.user.suspended ? "Restored." : "Suspended.", loadFlags)}>
                    {f.user.suspended ? "Restore" : "Suspend"}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/flags/${f.id}`, { method: "PATCH", body: { status: "dismissed" } }), "Dismissed (not abuse).", loadFlags)}>
                    Not abuse
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="text-muted">The word list is managed in the <b>Safety Centre</b> tab.</p>
        </>
      )}

      {tab === "Lives" && (
        <div className="admin-table">
          {liveAdmin && (
            <>
              <div className="admin-stats" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
                {[
                  ["Live now", liveAdmin.stats.activeLives],
                  ["Watching now", liveAdmin.stats.liveViewers],
                  ["Active calls", liveAdmin.stats.activeCalls],
                  ["Lives today", liveAdmin.stats.sessionsToday],
                  ["Lives this month", liveAdmin.stats.sessionsMonth],
                  ["Viewers today", liveAdmin.stats.viewersToday],
                  ["Stopped this month", liveAdmin.stats.stoppedMonth],
                  ["Open live reports", liveAdmin.stats.openReports],
                ].map(([k, v]) => (
                  <div key={k as string} className="biz-card" style={{ padding: 10 }}>
                    <small className="text-muted">{k}</small>
                    <strong style={{ fontSize: 22 }}>{v}</strong>
                  </div>
                ))}
              </div>
              <p className="text-muted" style={{ margin: "8px 0" }}>
                Video service: signaling {liveAdmin.health.signaling}, relay server (TURN) {liveAdmin.health.turn ? "on" : "not set up (some networks may fail to connect)"}. {liveAdmin.health.provider} Private call content is never shown here.
              </p>
              {liveAdmin.reports.length > 0 && <strong>Reports about live broadcasts</strong>}
              {liveAdmin.reports.map((r) => (
                <div key={r.id} className="admin-user">
                  <div>
                    <strong>{r.hostName}</strong> <span className="role-tag">{r.reason.replace("Live: ", "")}</span>
                    <small className="text-muted" style={{ display: "block" }}>
                      Reported by {r.reporter} · {shortTime(r.at)} · {r.details}
                    </small>
                  </div>
                  <div className="admin-actions">
                    {lives.find((l) => l.host.id === r.hostId) && (
                      <button type="button" className="btn btn-secondary" onClick={() => act(async () => { await api(`/admin/lives/${lives.find((l) => l.host.id === r.hostId)!.id}`, { method: "DELETE" }); await api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status: "resolved" } }); }, "Live stopped and report resolved.", loadLives)}>
                        Stop live
                      </button>
                    )}
                    <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status: "resolved" } }), "Report resolved.", loadLives)}>
                      Resolve
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status: "dismissed" } }), "Report dismissed.", loadLives)}>
                      Dismiss
                    </button>
                  </div>
                </div>
              ))}
              <strong>Live now</strong>
            </>
          )}
          {lives.length === 0 && <p className="text-muted">No one is live right now.</p>}
          {lives.map((l) => (
            <div key={l.id} className="admin-user">
              <div>
                <strong>
                  <Radio size={14} /> {l.host.name}
                </strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {l.title}{l.visibility && l.visibility !== "public" ? ` · ${l.visibility === "private" ? "private" : "followers only"}` : ""} · {l.viewers} watching · 💎 {l.coins} · started {shortTime(new Date(l.startedAt).toISOString())}
                </small>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => act(() => api(`/admin/lives/${l.id}`, { method: "DELETE" }), "Live ended.", loadLives)}>
                End live
              </button>
            </div>
          ))}
        </div>
      )}

      {tab === "Live assets" && <AdminLiveAssets />}

      {tab === "Features" && (
        <div className="admin-table">
          <p className="text-muted">Choose how many followers a member needs before each feature opens by itself. 0 means everyone. Admins always have every feature.</p>
          {feats.map((f) => (
            <div key={f.key} className="admin-user">
              <div>
                <strong>{f.label}</strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {f.desc}
                </small>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label className="text-muted" style={{ fontSize: 13 }}>
                  Followers needed{" "}
                  <input
                    className="input"
                    type="number"
                    min={0}
                    aria-label={`Followers needed for ${f.label}`}
                    style={{ width: 90 }}
                    value={f.min}
                    onChange={(e) => setFeats(feats.map((x) => (x.key === f.key ? { ...x, min: Math.max(0, Math.floor(Number(e.target.value) || 0)) } : x)))}
                  />
                </label>
                <label style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={f.enabled} onChange={(e) => setFeats(feats.map((x) => (x.key === f.key ? { ...x, enabled: e.target.checked } : x)))} /> On
                </label>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => act(() => api("/admin/features", { method: "PUT", body: { key: f.key, min: f.min, enabled: f.enabled } }), `${f.label} saved.`, async () => {})}
                >
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "Pricing" && (
        <div className="admin-table">
          <p className="text-muted">Prices are in naira. Plans marked &quot;not built yet&quot; can&apos;t be switched on until their feature exists. Payments need the Paystack key on the server.</p>
          {prods.map((p) => (
            <div key={p.key} className="admin-user">
              <div>
                <strong>{p.name}</strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {p.kind}{p.available ? "" : " · not built yet"}
                </small>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <label className="text-muted" style={{ fontSize: 13 }}>
                  ₦{" "}
                  <input className="input" type="number" min={0} aria-label={`Price of ${p.name}`} style={{ width: 110 }} value={p.price} onChange={(e) => setProds(prods.map((x) => (x.key === p.key ? { ...x, price: Math.max(0, Math.floor(Number(e.target.value) || 0)) } : x)))} />
                </label>
                <label style={{ fontSize: 13 }}>
                  <input type="checkbox" checked={p.enabled} disabled={!p.available} onChange={(e) => setProds(prods.map((x) => (x.key === p.key ? { ...x, enabled: e.target.checked } : x)))} /> On sale
                </label>
                <button type="button" className="btn btn-primary" onClick={() => act(() => api("/admin/products", { method: "PUT", body: { key: p.key, price: p.price, enabled: p.enabled } }), `${p.name} saved.`, async () => {})}>
                  Save
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === "Revenue" && rev && (
        <>
          <div className="admin-stats">
            <Stat label="All time" value={`₦${rev.totals.allTime.toLocaleString()}`} />
            <Stat label="Last 30 days" value={`₦${rev.totals.last30.toLocaleString()}`} />
            <Stat label="Pending" value={rev.totals.pending} />
            <Stat label="Failed" value={rev.totals.failed} />
          </div>
          <h3>Verified Business requests</h3>
          <div className="admin-table">
            {rev.verifications.length === 0 && <p className="text-muted">Nothing waiting.</p>}
            {rev.verifications.map((v) => (
              <div key={v.orderId} className="admin-user">
                <div>
                  <strong>{v.user}</strong>
                  <small className="text-muted" style={{ display: "block" }}>paid {shortTime(v.at)}</small>
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <button type="button" className="btn btn-primary" onClick={() => act(() => api(`/admin/orders/${v.orderId}`, { body: { approve: true } }), "Verified ✔", async () => setRev(await api("/admin/revenue")))}>Approve</button>
                  <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/orders/${v.orderId}`, { body: { approve: false } }), "Rejected (refund in Paystack).", async () => setRev(await api("/admin/revenue")))}>Reject</button>
                </div>
              </div>
            ))}
          </div>
          <h3>By plan</h3>
          <div className="admin-table">
            {rev.byProduct.length === 0 && <p className="text-muted">No payments yet.</p>}
            {rev.byProduct.map((r) => (
              <div key={r.name} className="admin-user">
                <strong>{r.name}</strong>
                <span>{r.orders} orders · ₦{r.naira.toLocaleString()}</span>
              </div>
            ))}
          </div>
          <h3>Recent payments</h3>
          <div className="admin-table">
            {rev.recent.map((r) => (
              <div key={r.id} className="admin-user">
                <div>
                  <strong>{r.product}</strong>
                  <small className="text-muted" style={{ display: "block" }}>{r.user} · {shortTime(r.at)}</small>
                </div>
                <span>₦{r.naira.toLocaleString()}</span>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "Safety Centre" && <SafetyCentre />}

      {tab === "Reports" && (
        <>
          <div className="seg" role="group" aria-label="Report status">
            {["open", "resolved", "dismissed", "all"].map((s) => (
              <button key={s} type="button" aria-pressed={rstatus === s} onClick={() => setRstatus(s)}>
                {s}
              </button>
            ))}
          </div>
          <div className="admin-table">
            {reports.length === 0 && <p className="text-muted">No reports here.</p>}
            {reports.map((r) => (
              <div key={r.id} className="admin-user">
                <div>
                  <strong>
                    {r.target.name} <span className="text-muted">@{r.target.username}</span>
                  </strong>
                  <small style={{ display: "block" }}>
                    {r.reason}
                    {r.details ? `: ${r.details}` : ""}
                  </small>
                  <small className="text-muted" style={{ display: "block" }}>
                    Reported by {r.reporter.name} (@{r.reporter.username}) · {shortTime(r.at)} · {r.totalAgainst} report{r.totalAgainst > 1 ? "s" : ""} against them · {r.status}
                  </small>
                </div>
                <div className="admin-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => act(() => api(`/admin/users/${r.target.id}`, { method: "PATCH", body: { suspended: !r.target.suspended } }), r.target.suspended ? "Restored." : "Suspended.", loadReports)}>
                    {r.target.suspended ? "Restore" : "Suspend"}
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status: "resolved" } }), "Marked resolved.", loadReports)}>
                    Resolved
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => act(() => api(`/admin/reports/${r.id}`, { method: "PATCH", body: { status: "dismissed" } }), "Dismissed.", loadReports)}>
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "Announce" && (
        <>
          <form
            style={{ display: "grid", gap: 8, maxWidth: 560 }}
            onSubmit={(e) => {
              e.preventDefault();
              if (!window.confirm("Send this to every member as a notification and a banner?")) return;
              void act(() => api("/admin/announcements", { body: annForm }).then(() => setAnnForm({ title: "", body: "" })), "Announcement sent.", async () => {
                const r = await api<{ announcements: typeof ann }>("/admin/announcements");
                setAnn(r.announcements);
              });
            }}
          >
            <p className="text-muted" style={{ margin: 0 }}>
              <Megaphone size={14} /> Sends a notification to everyone and shows a banner at the top of the chat list for 14 days.
            </p>
            <input className="input" aria-label="Title" placeholder="Title" maxLength={80} value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} required />
            <textarea className="input" aria-label="Message" placeholder="Message" maxLength={500} rows={4} value={annForm.body} onChange={(e) => setAnnForm({ ...annForm, body: e.target.value })} required />
            <button type="submit" className="btn btn-primary">
              Send announcement
            </button>
          </form>
          <h3>Sent</h3>
          <div className="admin-table">
            {ann.map((a) => (
              <div key={a.id} className="admin-user">
                <div>
                  <strong>{a.title}</strong>
                  <small style={{ display: "block" }}>{a.body}</small>
                  <small className="text-muted">{shortTime(a.at)}</small>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {tab === "Activity log" && (
        <div className="admin-table">
          {log.length === 0 && <p className="text-muted">Nothing yet.</p>}
          {log.map((l) => (
            <div key={l.id} className="admin-user">
              <div>
                <strong>{l.action}</strong>
                <small className="text-muted" style={{ display: "block" }}>
                  by @{l.admin ?? "?"}
                  {l.target ? ` on @${l.target}` : ""}
                  {l.detail ? ` · ${l.detail}` : ""} · {shortTime(l.at)}
                </small>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
