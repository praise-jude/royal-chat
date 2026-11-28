"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Plus, X } from "lucide-react";
import { api, shortTime, type Community, type Post } from "@/lib/api";

function Detail({ community, onBack, onChanged }: { community: Community; onBack: () => void; onChanged: () => void }) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setPosts((await api<{ posts: Post[] }>(`/communities/${community.id}/posts`)).posts);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [community.id]);

  useEffect(() => {
    if (!community.joined) return;
    const first = setTimeout(load, 0);
    const t = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [community.joined, load]);

  async function toggle() {
    try {
      await api(`/communities/${community.id}/members`, { method: community.joined ? "DELETE" : "POST" });
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function post(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body) return;
    setDraft("");
    try {
      await api(`/communities/${community.id}/posts`, { body: { body } });
      await load();
      onChanged();
    } catch (err) {
      setDraft(body);
      setError((err as Error).message);
    }
  }

  return (
    <section className="page" aria-label={community.name}>
      <div className="pane-head">
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Back to communities" onClick={onBack}>
          <ArrowLeft size={20} />
        </button>
        <h2 style={{ flex: 1, fontSize: 20 }}>{community.name}</h2>
        <button type="button" className="btn btn-secondary" onClick={toggle}>
          {community.joined ? "Leave" : "Join"}
        </button>
      </div>
      <p className="text-muted" style={{ padding: "12px 16px 0", margin: 0 }}>
        {community.members} {community.members === 1 ? "member" : "members"}
        {community.description ? ` · ${community.description}` : ""}
      </p>
      {error && (
        <p role="alert" style={{ padding: "8px 16px 0", margin: 0, color: "var(--danger)", fontSize: 13 }}>
          {error}
        </p>
      )}
      {community.joined ? (
        <>
          <form className="composer" onSubmit={post}>
            <input
              className="input"
              placeholder="Share something with the community"
              aria-label="New post"
              value={draft}
              maxLength={2000}
              onChange={(e) => setDraft(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
              Post
            </button>
          </form>
          <div className="cards">
            {posts.length === 0 && <p className="text-muted">No posts yet. Start the conversation.</p>}
            {posts.map((p) => (
              <article key={p.id} className="card">
                <div className="kicker">
                  {p.author.displayName} · {shortTime(p.at)}
                </div>
                <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{p.body}</div>
              </article>
            ))}
          </div>
        </>
      ) : (
        <p className="text-muted" style={{ padding: 16 }}>
          Join to read and write posts.
        </p>
      )}
    </section>
  );
}

export default function CommunitiesView() {
  const [list, setList] = useState<Community[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      setList((await api<{ communities: Community[] }>("/communities")).communities);
      setLoaded(true);
    } catch {
      /* next load retries */
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    return () => clearTimeout(first);
  }, [load]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const { id } = await api<{ id: string }>("/communities", { body: { name, description } });
      setCreating(false);
      setName("");
      setDescription("");
      await load();
      setOpenId(id);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const open = list.find((c) => c.id === openId);
  if (open) return <Detail community={open} onBack={() => setOpenId(null)} onChanged={load} />;

  return (
    <section className="page" aria-labelledby="comm-title">
      <div className="pane-head">
        <h2 id="comm-title">Communities</h2>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label={creating ? "Cancel" : "New community"}
          onClick={() => setCreating((c) => !c)}
        >
          {creating ? <X size={20} /> : <Plus size={20} strokeWidth={1.8} />}
        </button>
      </div>
      {creating && (
        <form className="cards" onSubmit={create}>
          <input
            className="input"
            placeholder="Community name"
            aria-label="Community name"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            autoFocus
            required
          />
          <input
            className="input"
            placeholder="What is it about? (optional)"
            aria-label="Description"
            value={description}
            maxLength={300}
            onChange={(e) => setDescription(e.target.value)}
          />
          {error && (
            <p role="alert" style={{ margin: 0, color: "var(--danger)", fontSize: 13 }}>
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={name.trim().length < 3}>
            Create community
          </button>
        </form>
      )}
      <div className="cards">
        {loaded && list.length === 0 && <p className="text-muted">No communities yet. Create the first one with +.</p>}
        {list.map((c) => (
          <button key={c.id} type="button" className="card" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setOpenId(c.id)}>
            <div className="kicker">
              {c.members} {c.members === 1 ? "member" : "members"}
              {c.joined ? " · Joined" : ""}
            </div>
            <h3>{c.name}</h3>
            <div className="text-muted">
              {c.last ? `Latest: ${c.last.body.slice(0, 80)} · ${shortTime(c.last.at)}` : c.description || "No posts yet"}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
