"use client";

import { useCallback, useEffect, useState } from "react";
import { Megaphone, Plus, X } from "lucide-react";
import { api, initials, shortTime, type Community, type StatusGroup } from "@/lib/api";
import Avatar from "./Avatar";

export default function UpdatesView() {
  const [groups, setGroups] = useState<StatusGroup[]>([]);
  const [channels, setChannels] = useState<Community[]>([]);
  const [viewing, setViewing] = useState<StatusGroup | null>(null);
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const [g, c] = await Promise.all([
        api<{ groups: StatusGroup[] }>("/updates"),
        api<{ communities: Community[] }>("/communities"),
      ]);
      setGroups(g.groups);
      setChannels(c.communities.filter((x) => x.joined && x.last));
    } catch {
      /* next poll retries */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 10000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  async function view(g: StatusGroup) {
    setViewing(g);
    const unseen = g.statuses.filter((s) => !s.viewed);
    await Promise.all(unseen.map((s) => api(`/updates/${s.id}/view`, { method: "POST", body: {} }).catch(() => {})));
    if (unseen.length) load();
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      await api("/updates", { body: { body: draft } });
      setDraft("");
      setComposing(false);
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <section className="page" aria-labelledby="upd-title">
      <div className="pane-head">
        <h2 id="upd-title">Updates</h2>
      </div>
      <h3 className="section-label">Status</h3>
      <div className="status-row">
        <button type="button" className="status-item" onClick={() => (mine ? view(mine) : setComposing(true))}>
          {mine ? (
            <Avatar initials={initials(mine.user.displayName)} size={56} ring="seen" />
          ) : (
            <div className="avatar add" style={{ width: 56, height: 56 }} aria-hidden>
              <Plus size={22} />
            </div>
          )}
          <span>My status</span>
        </button>
        {others.map((g) => {
          const fresh = g.statuses.some((s) => !s.viewed);
          return (
            <button
              key={g.user.id}
              type="button"
              className="status-item"
              onClick={() => view(g)}
              aria-label={`${g.user.displayName}'s status, ${fresh ? "new" : "viewed"}`}
            >
              <Avatar initials={initials(g.user.displayName)} size={56} ring={fresh ? "new" : "seen"} />
              <span>{g.user.displayName.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
      {others.length === 0 && (
        <p className="text-muted" style={{ padding: "8px 16px 0", margin: 0, fontSize: 13 }}>
          Statuses from people you chat with appear here for 24 hours.
        </p>
      )}

      {composing && (
        <form className="cards" onSubmit={post}>
          <input
            className="input"
            placeholder="What's on your mind? (lasts 24 hours)"
            aria-label="New status"
            value={draft}
            maxLength={280}
            onChange={(e) => setDraft(e.target.value)}
            autoFocus
          />
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 13 }}>
              {error}
            </p>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
              Post status
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setComposing(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {!composing && (
        <div style={{ padding: "12px 16px 0" }}>
          <button type="button" className="btn btn-secondary" onClick={() => setComposing(true)}>
            <Plus size={16} /> Add a status
          </button>
        </div>
      )}

      {viewing && (
        <div className="cards" role="dialog" aria-label={`${viewing.user.displayName}'s status`}>
          <article className="card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div className="kicker">{viewing.mine ? "Your status" : viewing.user.displayName}</div>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={() => setViewing(null)}>
                <X size={18} />
              </button>
            </div>
            {viewing.statuses.map((s) => (
              <p key={s.id} style={{ margin: "8px 0 0" }}>
                {s.body} <span className="text-muted">· {shortTime(s.at)}</span>
              </p>
            ))}
          </article>
        </div>
      )}

      <h3 className="section-label">Channels</h3>
      <div className="rows" style={{ flex: "none" }}>
        {channels.length === 0 && (
          <p className="text-muted" style={{ padding: "0 16px" }}>
            Communities you join show their latest post here.
          </p>
        )}
        {channels.map((c) => (
          <div key={c.id} className="row" style={{ cursor: "default" }}>
            <div className="avatar alt" style={{ width: 46, height: 46 }} aria-hidden>
              <Megaphone size={20} />
            </div>
            <div className="row-main">
              <div className="row-top">
                <span>{c.name}</span>
                <span className="row-time text-muted">{c.last ? shortTime(c.last.at) : ""}</span>
              </div>
              <div className="row-preview text-muted">{c.last?.body}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
