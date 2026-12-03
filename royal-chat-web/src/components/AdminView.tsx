"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, Ban, Coins, LogOut, Megaphone, Radio, ShieldCheck, Trash2, UserCheck } from "lucide-react";
import { api, shortTime } from "@/lib/api";

type Stats = {
  users: Record<string, number>;
  messages: Record<string, number>;
  gifts: Record<string, number>;
  reports: { open: number };
  wallets: { circulating: number };
  extra: Record<string, number>;
  lives: number;
  growth: { day: string; n: number }[];
};
type AUser = { id: string; username: string; displayName: string; email: string | null; phone: string | null; verified: boolean; suspended: boolean; isAdmin: boolean; createdAt: string; lastSeen: string | null; coins: number; messages: number; followers: number; openReports: number };
type Report = { id: number; reason: string; details: string | null; status: string; at: string; target: { id: string; username: string; name: string; suspended: boolean }; reporter: { username: string; name: string }; totalAgainst: number };
type ALive = { id: string; title: string; host: { id: string; name: string }; viewers: number; startedAt: number; coins: number };

const TABS = ["Overview", "Members", "Lives", "Reports", "Announce", "Activity log"] as const;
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
  const [reports, setReports] = useState<Report[]>([]);
  const [rstatus, setRstatus] = useState("open");
  const [ann, setAnn] = useState<{ id: number; title: string; body: string; at: string }[]>([]);
  const [annForm, setAnnForm] = useState({ title: "", body: "" });
  const [log, setLog] = useState<{ id: number; action: string; detail: string | null; at: string; admin: string | null; target: string | null }[]>([]);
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
    const r = await guard(() => api<{ lives: ALive[] }>("/admin/lives"));
    if (r) setLives(r.lives);
  }, [guard]);
  const loadReports = useCallback(async () => {
    const r = await guard(() => api<{ reports: Report[] }>(`/admin/reports?status=${rstatus}`));
    if (r) setReports(r.reports);
  }, [guard, rstatus]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "Overview") void loadStats();
      if (tab === "Members") void loadUsers();
      if (tab === "Lives") void loadLives();
      if (tab === "Reports") void loadReports();
      if (tab === "Announce") void guard(() => api<{ announcements: typeof ann }>("/admin/announcements")).then((r) => r && setAnn(r.announcements));
      if (tab === "Activity log") void guard(() => api<{ log: typeof log }>("/admin/log")).then((r) => r && setLog(r.log));
    }, tab === "Members" ? 250 : 0);
    const iv = tab === "Overview" || tab === "Lives" ? setInterval(() => (tab === "Overview" ? void loadStats() : void loadLives()), 8000) : undefined;
    return () => {
      clearTimeout(t);
      if (iv) clearInterval(iv);
    };
  }, [tab, loadStats, loadUsers, loadLives, loadReports, guard]);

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
            <Stat label="Verified / groups" value={`${stats.users.verified} / ${stats.extra.groups}`} />
          </div>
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
                    {u.displayName} {u.verified && <BadgeCheck size={15} style={{ color: "#3b9cff", verticalAlign: "-2px" }} />} {u.isAdmin && <span className="role-tag">Admin</span>} {u.suspended && <span className="role-tag" style={{ background: "#ff3b4e" }}>Suspended</span>}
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

      {tab === "Lives" && (
        <div className="admin-table">
          {lives.length === 0 && <p className="text-muted">No one is live right now.</p>}
          {lives.map((l) => (
            <div key={l.id} className="admin-user">
              <div>
                <strong>
                  <Radio size={14} /> {l.host.name}
                </strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {l.title} · {l.viewers} watching · 💎 {l.coins} · started {shortTime(new Date(l.startedAt).toISOString())}
                </small>
              </div>
              <button type="button" className="btn btn-secondary" onClick={() => act(() => api(`/admin/lives/${l.id}`, { method: "DELETE" }), "Live ended.", loadLives)}>
                End live
              </button>
            </div>
          ))}
        </div>
      )}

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
