"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, CornerUpLeft, MoreHorizontal, Phone, Search, SquarePen, Trash2, Video, X } from "lucide-react";
import {
  REACTIONS,
  api,
  initials,
  presenceText,
  shortTime,
  type ChatMessage,
  type Conversation,
  type Me,
  type Peer,
} from "@/lib/api";

function Avatar({ name, size, online }: { name: string; size: number; online?: boolean }) {
  return (
    <div className="avatar-wrap" aria-hidden>
      <div className="avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}>
        {initials(name)}
      </div>
      {online && <span className="online-dot" />}
    </div>
  );
}

export default function ChatApp() {
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [peer, setPeer] = useState<Peer | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [menuFor, setMenuFor] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);
  const [find, setFind] = useState("");
  const [found, setFound] = useState<Me[]>([]);
  const thread = useRef<HTMLDivElement>(null);
  const lastTyping = useRef(0);

  const loadConvs = useCallback(async () => {
    try {
      const r = await api<{ conversations: Conversation[] }>("/conversations");
      setConvs(r.conversations);
      setLoaded(true);
    } catch {
      /* transient network error: the next poll retries */
    }
  }, []);

  // Chat list refreshes every 4 seconds.
  useEffect(() => {
    const first = setTimeout(loadConvs, 0);
    const t = setInterval(loadConvs, 4000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [loadConvs]);

  const pull = useCallback(async () => {
    if (!activeId) return;
    try {
      const r = await api<{ messages: ChatMessage[]; peer: Peer }>(`/conversations/${activeId}/messages`);
      setMessages(r.messages);
      setPeer(r.peer);
    } catch {
      /* retry on next tick */
    }
  }, [activeId]);

  // The open conversation refreshes every 1.5 seconds (messages, ticks, reactions, typing, presence).
  useEffect(() => {
    if (!activeId) return;
    const first = setTimeout(pull, 0);
    const t = setInterval(pull, 1500);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [activeId, pull]);

  const lastId = messages.length ? messages[messages.length - 1].id : 0;
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight });
  }, [lastId, activeId]);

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
    setPeer(null);
    setReplyTo(null);
    setMenuFor(null);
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
    const reply = replyTo;
    setDraft("");
    setReplyTo(null);
    setError("");
    try {
      await api(`/conversations/${activeId}/messages`, { body: { body, replyTo: reply?.id } });
      await pull();
      loadConvs();
    } catch (err) {
      setDraft(body);
      setReplyTo(reply);
      setError((err as Error).message);
    }
  }

  function onType(v: string) {
    setDraft(v);
    // Tell the server we're typing, at most once every 2 seconds.
    if (activeId && v && Date.now() - lastTyping.current > 2000) {
      lastTyping.current = Date.now();
      api(`/conversations/${activeId}/typing`, { method: "POST", body: {} }).catch(() => {});
    }
  }

  async function react(m: ChatMessage, emoji: string) {
    setMenuFor(null);
    const mineNow = m.reactions.find((r) => r.mine)?.emoji;
    await api(`/conversations/${activeId}/messages/${m.id}/reaction`, {
      method: "PUT",
      body: { emoji: mineNow === emoji ? null : emoji },
    }).catch((e) => setError((e as Error).message));
    pull();
  }

  async function remove(m: ChatMessage) {
    setMenuFor(null);
    if (!window.confirm("Delete this message for everyone?")) return;
    await api(`/conversations/${activeId}/messages/${m.id}`, { method: "DELETE" }).catch((e) => setError((e as Error).message));
    pull();
    loadConvs();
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
              <Avatar name={c.other.displayName} size={46} online={c.online} />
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
              <Avatar name={active.other.displayName} size={38} online={peer?.online ?? active.online} />
              <div className="who">
                <strong>{active.other.displayName}</strong>
                <div className={peer?.typing || peer?.online ? "status-online" : "text-muted"} style={{ fontSize: 12 }}>
                  {peer ? presenceText(peer) : ""}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Voice call (coming soon)" disabled>
                <Phone size={20} strokeWidth={1.8} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Video call (coming soon)" disabled>
                <Video size={20} strokeWidth={1.8} />
              </button>
            </header>

            <div className="thread" role="log" aria-live="polite" ref={thread} onClick={() => setMenuFor(null)}>
              {messages.length === 0 && <p className="text-muted">No messages yet. Say hello.</p>}
              {messages.map((m) => (
                <div key={m.id} className={`msg ${m.mine ? "mine" : ""}`}>
                  <div className={`bubble ${m.mine ? "mine" : ""} ${m.deleted ? "deleted" : ""}`}>
                    {m.replyTo && !m.deleted && (
                      <div className="quote">
                        <strong>{m.replyTo.mine ? "You" : active.other.displayName}</strong>
                        <div>{m.replyTo.deleted ? "Message deleted" : m.replyTo.body}</div>
                      </div>
                    )}
                    {m.deleted ? <em>This message was deleted</em> : m.body}
                    <div className="meta" style={{ justifyContent: m.mine ? "flex-end" : "flex-start" }}>
                      {shortTime(m.at)}
                      {m.mine && !m.deleted && (m.read ? <CheckCheck size={14} aria-label="Read" /> : <Check size={14} aria-label="Sent" />)}
                    </div>
                  </div>
                  {m.reactions.length > 0 && (
                    <div className="reactions">
                      {m.reactions.map((r) => (
                        <span key={r.emoji} className={r.mine ? "mine" : ""}>
                          {r.emoji} {r.count > 1 ? r.count : ""}
                        </span>
                      ))}
                    </div>
                  )}
                  {!m.deleted && (
                    <div className="msg-actions">
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon"
                        aria-label="Message actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuFor(menuFor === m.id ? null : m.id);
                        }}
                      >
                        <MoreHorizontal size={16} />
                      </button>
                      {menuFor === m.id && (
                        <div className="menu" role="menu" onClick={(e) => e.stopPropagation()}>
                          <div className="emoji-row">
                            {REACTIONS.map((emoji) => (
                              <button key={emoji} type="button" role="menuitem" onClick={() => react(m, emoji)}>
                                {emoji}
                              </button>
                            ))}
                          </div>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setReplyTo(m);
                              setMenuFor(null);
                            }}
                          >
                            <CornerUpLeft size={14} /> Reply
                          </button>
                          {m.mine && (
                            <button type="button" role="menuitem" onClick={() => remove(m)}>
                              <Trash2 size={14} /> Delete for everyone
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              {peer?.typing && (
                <div className="typing" aria-label={`${active.other.displayName} is typing`}>
                  <i />
                  <i />
                  <i />
                </div>
              )}
            </div>

            {error && (
              <p role="alert" style={{ margin: 0, padding: "4px 16px", color: "var(--danger)", fontSize: 13 }}>
                {error}
              </p>
            )}
            {replyTo && (
              <div className="reply-bar">
                <div>
                  <strong>Replying to {replyTo.mine ? "yourself" : active.other.displayName}</strong>
                  <div className="text-muted">{replyTo.body.slice(0, 100)}</div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            <form className="composer" onSubmit={send}>
              <input
                className="input"
                placeholder={`Message ${active.other.displayName.split(" ")[0]}`}
                aria-label="Message"
                value={draft}
                maxLength={4000}
                onChange={(e) => onType(e.target.value)}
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
