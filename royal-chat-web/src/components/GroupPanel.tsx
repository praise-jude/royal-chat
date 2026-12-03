"use client";

import { useCallback, useEffect, useState } from "react";
import { LogOut, ShieldCheck, ShieldOff, UserMinus, UserPlus, X } from "lucide-react";
import VerifiedBadge from "@/components/VerifiedBadge";
import { rotateKey, shareCurrentKey } from "@/lib/e2e";
import { api, initials, type Me, type Member } from "@/lib/api";

type Info = { title: string; myRole: "admin" | "member"; members: Member[] };

/** Group details: members, admin tools (add / remove / promote / rename) and leaving the group. */
export default function GroupPanel({ convId, encrypted, onClose, onChanged, onLeft }: { convId: string; encrypted: boolean; onClose: () => void; onChanged: () => void; onLeft: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [find, setFind] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<Info>(`/conversations/${convId}/members`);
      setInfo(r);
      setName(r.title);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [convId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (find.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(find.trim())}`)
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [find]);

  async function run(fn: () => Promise<unknown>, after?: () => void) {
    setError("");
    try {
      await fn();
      await load();
      onChanged();
      after?.();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const admin = info?.myRole === "admin";
  const inGroup = new Set(info?.members.map((m) => m.username));
  return (
    <aside className="group-panel" aria-label="Group info">
      <div className="pane-head">
        <h2>Group info</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close group info" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {error && (
        <p role="alert" style={{ margin: 0, padding: "4px 16px", color: "var(--danger)", fontSize: 13 }}>
          {error}
        </p>
      )}
      {info && (
        <div className="group-body">
          {admin ? (
            <form
              className="group-rename"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim() && name.trim() !== info.title) run(() => api(`/conversations/${convId}`, { method: "PATCH", body: { name: name.trim() } }));
              }}
            >
              <input className="input" aria-label="Group name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
              <button className="btn btn-primary" type="submit" disabled={!name.trim() || name.trim() === info.title}>
                Save
              </button>
            </form>
          ) : (
            <h3 style={{ padding: "0 16px" }}>{info.title}</h3>
          )}

          <h4 className="text-muted" style={{ padding: "12px 16px 4px" }}>
            {info.members.length} members
          </h4>
          {info.members.map((m) => (
            <div key={m.id} className="row" style={{ cursor: "default" }}>
              <div className="avatar-wrap" aria-hidden>
                <div className="avatar" style={{ width: 38, height: 38, fontSize: 13 }}>
                  {initials(m.displayName)}
                </div>
                {m.online && <span className="online-dot" />}
              </div>
              <div className="row-main">
                <div className="row-top">
                  <span>
                    {m.me ? "You" : m.displayName}
                    {m.verified && <VerifiedBadge />}
                  </span>
                  {m.role === "admin" && <span className="role-tag">Admin</span>}
                </div>
                <div className="row-preview text-muted">@{m.username}</div>
              </div>
              {admin && !m.me && (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={m.role === "admin" ? `Remove ${m.displayName} as admin` : `Make ${m.displayName} an admin`}
                    title={m.role === "admin" ? "Remove admin" : "Make admin"}
                    onClick={() => run(() => api(`/conversations/${convId}/members/${m.id}`, { method: "PUT", body: { role: m.role === "admin" ? "member" : "admin" } }))}
                  >
                    {m.role === "admin" ? <ShieldOff size={16} /> : <ShieldCheck size={16} />}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-icon"
                    aria-label={`Remove ${m.displayName} from the group`}
                    title="Remove from group"
                    onClick={() => window.confirm(`Remove ${m.displayName} from this group?`) && run(async () => { await api(`/conversations/${convId}/members/${m.id}`, { method: "DELETE" }); if (encrypted) await rotateKey(convId); })}
                  >
                    <UserMinus size={16} />
                  </button>
                </>
              )}
            </div>
          ))}

          {admin && (
            <div style={{ padding: "12px 16px" }}>
              <input className="input" placeholder="Add people by username" aria-label="Add people" value={find} onChange={(e) => setFind(e.target.value)} />
              {find.trim().length >= 2 &&
                found
                  .filter((u) => !inGroup.has(u.username))
                  .map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      className="row"
                      onClick={() =>
                        run(async () => { await api(`/conversations/${convId}/members`, { body: { username: u.username } }); if (encrypted) await shareCurrentKey(convId); }, () => {
                          setFind("");
                          setFound([]);
                        })
                      }
                    >
                      <UserPlus size={18} />
                      <div className="row-main">
                        <div className="row-top">
                          <span>{u.displayName}</span>
                        </div>
                        <div className="row-preview text-muted">@{u.username}</div>
                      </div>
                    </button>
                  ))}
            </div>
          )}

          <div style={{ padding: "8px 16px 24px" }}>
            <button
              type="button"
              className="btn btn-ghost"
              style={{ color: "var(--danger)" }}
              onClick={() => {
                const me = info.members.find((m) => m.me);
                if (me && window.confirm("Leave this group?")) run(() => api(`/conversations/${convId}/members/${me.id}`, { method: "DELETE" }), onLeft);
              }}
            >
              <LogOut size={16} /> Leave group
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}
