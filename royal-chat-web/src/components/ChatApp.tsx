"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Phone, Search, SquarePen, Video, X } from "lucide-react";
import { api, initials, shortTime, type ChatMessage, type Conversation, type Me } from "@/lib/api";

function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <div className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }} aria-hidden>
      {initials(name)}
    </div>
  );
}

export default function ChatApp() {
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [find, setFind] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const thread = useRef<HTMLDivElement>(null);
  const lastId = useRef(0);

  const loadConvs = useCallback(async () => {
    try {
      const r = await api<{ conversations: Conversation[] }>("/conversations");
      setConvs(r.conversations);
      setLoaded(true);
    } catch {
      /* transient network error: the next poll retries */
    }
  }, []);

  // Poll the chat list every 4 seconds (no websockets yet).
  useEffect(() => {
    const first = setTimeout(loadConvs, 0);
    const t = setInterval(loadConvs, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [loadConvs]);

  // Load and poll the open conversation.
  useEffect(() => {
    if (!activeId) return;
    let stop = false;
    lastId.current = 0;
    const pull = async (reset: boolean) => {
      try {
        const r = await api<{ messages: ChatMessage[] }>(
          `/conversations/${activeId}/messages${reset ? "" : `?after=${lastId.current}`}`,
        );
        if (stop) return;
        if (reset) setMessages(r.messages);
        else if (r.messages.length) setMessages((m) => [...m, ...r.messages]);
        if (r.messages.length) lastId.current = r.messages[r.messages.length - 1].id;
      } catch {
        /* retry on next tick */
      }
    };
    pull(true);
    const t = setInterval(() => pull(false), 2500);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [activeId]);

  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [messages.length, activeId]);

  // People search for "new chat".
  useEffect(() => {
    if (find.trim().length < 2) return;
    const t = setTimeout(() => {
      api<{ users: Me[] }>(`/users?q=${encodeURIComponent(find.trim())}`)
        .then((r) => setFound(r.users))
        .catch(() => setFound([]));
    }, 250);
    return () => clearTimeout(t);
  }, [find]);

  const active = convs.find((c) => c.id === activeId) ?? null;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? convs.filter((c) => c.other.displayName.toLowerCase().includes(q) || c.other.username.includes(q)) : convs;
  }, [convs, query]);

  function open(id: string) {
    setActiveId(id);
    setMessages([]);
    setMobileOpen(true);
    setConvs((cs) => cs.map((c) => (c.id === id ? { ...c, unread: 0 } : c)));
  }

  async function startChat(username: string) {
    try {
      const { id } = await api<{ id: string }>("/conversations", { body: { username } });
      setPicking(false);
      setFind("");
      setFound([]);
      await loadConvs();
      open(id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !activeId) return;
    setDraft("");
    setError("");
    try {
      const { message } = await api<{ message: ChatMessage }>(`/conversations/${activeId}/messages`, { body: { body } });
      setMessages((m) => [...m, message]);
      lastId.current = message.id;
      loadConvs();
    } catch (err) {
      setDraft(body);
      setError((err as Error).message);
    }
  }

  return (
    <div className="chats" data-open={mobileOpen}>
      <section className="list-pane" aria-label="Chat list">
        <div className="pane-head">
          <h2>Chats</h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="New chat"
            title="New chat"
            onClick={() => setPicking((p) => !p)}
          >
            {picking ? <X size={20} /> : <SquarePen size={20} strokeWidth={1.8} />}
          </button>
        </div>

        {picking ? (
          <div className="search">
            <input
              className="input"
              placeholder="Find people by username"
              aria-label="Find people"
              value={find}
              onChange={(e) => setFind(e.target.value)}
              autoFocus
            />
            <div style={{ paddingTop: 8 }}>
              {find.trim().length < 2 ? (
                <p className="text-muted" style={{ padding: 8 }}>
                  Type at least 2 letters of a username or name.
                </p>
              ) : found.length === 0 ? (
                <p className="text-muted" style={{ padding: 8 }}>
                  No one found.
                </p>
              ) : (
                found.map((u) => (
                  <button key={u.id} type="button" className="row" onClick={() => startChat(u.username)}>
                    <Avatar name={u.displayName} size={40} />
                    <div className="row-main">
                      <div className="row-top">
                        <span>{u.displayName}</span>
                      </div>
                      <div className="row-preview text-muted">@{u.username}</div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="search" style={{ position: "relative" }}>
            <Search size={16} aria-hidden style={{ position: "absolute", left: 26, top: 22, opacity: 0.55 }} />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder="Search"
              aria-label="Search chats"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}

        <div className="rows">
          {loaded && convs.length === 0 && (
            <p className="text-muted" style={{ padding: 16 }}>
              No chats yet. Tap the pencil to find someone by username.
            </p>
          )}
          {loaded && convs.length > 0 && visible.length === 0 && (
            <p className="text-muted" style={{ padding: 16 }}>
              No chats match “{query}”.
            </p>
          )}
          {visible.map((c) => (
            <button key={c.id} type="button" className="row" aria-current={c.id === activeId} onClick={() => open(c.id)}>
              <Avatar name={c.other.displayName} size={46} />
              <div className="row-main">
                <div className="row-top">
                  <span>{c.other.displayName}</span>
                  <span className="row-time text-muted">{c.last ? shortTime(c.last.at) : ""}</span>
                </div>
                <div className="row-preview text-muted">
                  {c.last ? `${c.last.mine ? "You: " : ""}${c.last.body}` : "Say hello"}
                </div>
              </div>
              {c.unread ? <span className="badge">{c.unread}</span> : null}
            </button>
          ))}
        </div>
      </section>

      <section className="convo" aria-label={active ? `Conversation with ${active.other.displayName}` : "Conversation"}>
        {active ? (
          <>
            <header className="convo-head">
              <button
                type="button"
                className="btn btn-ghost btn-icon back-btn"
                aria-label="Back to chats"
                onClick={() => setMobileOpen(false)}
              >
                <ArrowLeft size={20} />
              </button>
              <Avatar name={active.other.displayName} size={38} />
              <div className="who">
                <strong>{active.other.displayName}</strong>
                <div className="text-muted" style={{ fontSize: 12 }}>
                  @{active.other.username}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Voice call (coming soon)" disabled>
                <Phone size={20} strokeWidth={1.8} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Video call (coming soon)" disabled>
                <Video size={20} strokeWidth={1.8} />
              </button>
            </header>

            <div className="thread" role="log" aria-live="polite" ref={thread}>
              {messages.length === 0 && <p className="text-muted">No messages yet. Say hello.</p>}
              {messages.map((m) => (
                <div key={m.id} className={`bubble ${m.mine ? "mine" : ""}`}>
                  {m.body}
                  <div className="meta" style={{ justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                    {shortTime(m.at)}
                    {m.mine && (m.read ? <CheckCheck size={14} aria-label="Read" /> : <Check size={14} aria-label="Sent" />)}
                  </div>
                </div>
              ))}
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, padding: "4px 16px", color: "var(--danger)", fontSize: 13 }}>
                {error}
              </p>
            )}
            <form className="composer" onSubmit={send}>
              <input
                className="input"
                placeholder={`Message ${active.other.displayName.split(" ")[0]}`}
                aria-label="Message"
                value={draft}
                maxLength={4000}
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
                Send
              </button>
            </form>
          </>
        ) : (
          <div style={{ display: "grid", placeItems: "center", height: "100%" }} className="text-muted">
            <p>Select a chat, or start a new one.</p>
          </div>
        )}
      </section>
    </div>
  );
}
