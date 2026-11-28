"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Bell, Check, CheckCheck, CornerUpLeft, FileText, Info, Mic, MoreHorizontal, Paperclip, Phone, Search, Send, SquarePen, Trash2, Users, Video, X } from "lucide-react";
import GroupPanel from "@/components/GroupPanel";
import { useCall } from "@/components/CallProvider";
import { useLive } from "@/lib/live";
import { enablePush, pushState } from "@/lib/push";
import {
  REACTIONS,
  api,
  fileSize,
  initials,
  presenceText,
  shortTime,
  uploadFile,
  type Attachment,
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

function AttachmentView({ a }: { a: Attachment }) {
  const src = `/api/attachments/${a.id}`;
  if (/^image\/(jpeg|png|gif|webp)$/.test(a.mime))
    return (
      <a href={src} target="_blank" rel="noreferrer" className="att-img">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={a.name} loading="lazy" />
      </a>
    );
  if (a.mime.startsWith("audio/")) return <audio className="att-audio" controls preload="none" src={src} aria-label="Voice message" />;
  if (/^video\/(mp4|webm|quicktime)$/.test(a.mime)) return <video className="att-img" controls preload="metadata" src={src} />;
  return (
    <a className="att-file" href={src} download={a.name}>
      <FileText size={22} />
      <span>
        <strong>{a.name}</strong>
        <small>{fileSize(a.size)}</small>
      </span>
    </a>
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
  const calls = useCall();
  const [groupMode, setGroupMode] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [groupSel, setGroupSel] = useState<Me[]>([]);
  const [showInfo, setShowInfo] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [push, setPush] = useState<"on" | "off" | "denied" | "unsupported">("unsupported");
  const recorder = useRef<{ rec: MediaRecorder; start: number; cancel: boolean } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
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

  useEffect(() => {
    pushState().then(setPush);
  }, []);

  // Chat list refreshes every 4 seconds.
  useEffect(() => {
    const first = setTimeout(loadConvs, 0);
    const t = setInterval(loadConvs, 15000);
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
    const t = setInterval(pull, 8000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [activeId, pull]);

  // Instant updates: the server pushes an event whenever something changes in a chat I belong to.
  useLive((e) => {
    if (e.type !== "chat") return;
    loadConvs();
    if (e.conversationId === activeId) void pull();
  });
  // "typing…" has no end event, so re-check shortly after it was last seen.
  const typing = peer?.typing;
  useEffect(() => {
    if (!typing) return;
    const t = setTimeout(pull, 4500);
    return () => clearTimeout(t);
  }, [typing, pull]);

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
    setShowInfo(false);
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

  async function sendFile(file: Blob, name: string, durationMs?: number) {
    if (!activeId) return;
    setBusy(true);
    setError("");
    try {
      const attachment = await uploadFile(activeId, file, name, durationMs);
      await api(`/conversations/${activeId}/messages`, { body: { attachmentId: attachment.id, replyTo: replyTo?.id } });
      setReplyTo(null);
      await pull();
      loadConvs();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleRecord() {
    if (recorder.current) {
      recorder.current.rec.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      const state = { rec, start: Date.now(), cancel: false };
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorder.current = null;
        setRecording(false);
        if (state.cancel || !chunks.length) return;
        const type = rec.mimeType.split(";")[0] || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        void sendFile(new Blob(chunks, { type }), `voice-note.${ext}`, Date.now() - state.start);
      };
      recorder.current = state;
      rec.start();
      setRecording(true);
    } catch {
      setError("Allow microphone access to record voice notes.");
    }
  }

  function cancelRecord() {
    if (recorder.current) {
      recorder.current.cancel = true;
      recorder.current.rec.stop();
    }
  }

  async function createGroup() {
    try {
      const { id } = await api<{ id: string }>("/conversations/group", { body: { name: groupName.trim(), usernames: groupSel.map((u) => u.username) } });
      setPicking(false);
      setGroupMode(false);
      setGroupName("");
      setGroupSel([]);
      setFind("");
      setFound([]);
      await loadConvs();
      open(id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const isGroup = active?.kind === "group";
  const headline = !active ? "" : isGroup ? (peer?.typing ? `${peer.typingNames.join(", ") || "Someone"} typing…` : `${active.memberCount} members`) : peer ? presenceText(peer) : "";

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
            <div className="seg" role="tablist" style={{ display: "flex", gap: 6, marginBottom: 8 }}>
              <button type="button" role="tab" aria-selected={!groupMode} className={`btn ${groupMode ? "btn-ghost" : "btn-primary"}`} onClick={() => setGroupMode(false)}>
                New chat
              </button>
              <button type="button" role="tab" aria-selected={groupMode} className={`btn ${groupMode ? "btn-primary" : "btn-ghost"}`} onClick={() => setGroupMode(true)}>
                <Users size={14} /> New group
              </button>
            </div>
            {groupMode && (
              <>
                <input className="input" placeholder="Group name" aria-label="Group name" value={groupName} maxLength={80} onChange={(e) => setGroupName(e.target.value)} style={{ marginBottom: 8 }} />
                {groupSel.length > 0 && (
                  <div className="chips">
                    {groupSel.map((u) => (
                      <button key={u.id} type="button" className="chip" onClick={() => setGroupSel((g) => g.filter((x) => x.id !== u.id))} aria-label={`Remove ${u.displayName}`}>
                        {u.displayName} <X size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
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
                  <button
                    key={u.id}
                    type="button"
                    className="row"
                    onClick={() => (groupMode ? setGroupSel((g) => (g.some((x) => x.id === u.id) ? g : [...g, u])) : startChat(u.username))}
                  >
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
            {groupMode && (
              <button type="button" className="btn btn-primary" style={{ width: "100%", marginTop: 8 }} disabled={!groupName.trim() || groupSel.length === 0} onClick={createGroup}>
                Create group ({groupSel.length})
              </button>
            )}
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

        {push === "off" && (
          <button type="button" className="notify-banner" onClick={() => enablePush().then(setPush)}>
            <Bell size={16} /> Turn on message notifications
          </button>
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
                  {c.last ? `${c.last.mine ? "You: " : c.last.sender ? `${c.last.sender}: ` : ""}${c.last.body}` : "Say hello"}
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
              <Avatar name={active.other.displayName} size={38} online={isGroup ? false : (peer?.online ?? active.online)} />
              <div className="who">
                <strong>{active.other.displayName}</strong>
                <div className={peer?.typing || (!isGroup && peer?.online) ? "status-online" : "text-muted"} style={{ fontSize: 12 }}>
                  {headline}
                </div>
              </div>
              {isGroup && (
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Group info" onClick={() => setShowInfo((v) => !v)}>
                  <Info size={20} strokeWidth={1.8} />
                </button>
              )}
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Voice call" disabled={isGroup || !!calls?.inCall} onClick={() => calls?.startCall(active.id, false)}>
                <Phone size={20} strokeWidth={1.8} />
              </button>
              <button type="button" className="btn btn-ghost btn-icon" aria-label="Video call" disabled={isGroup || !!calls?.inCall} onClick={() => calls?.startCall(active.id, true)}>
                <Video size={20} strokeWidth={1.8} />
              </button>
            </header>

            <div className="thread" role="log" aria-live="polite" ref={thread} onClick={() => setMenuFor(null)}>
              {messages.length === 0 && <p className="text-muted">No messages yet. Say hello.</p>}
              {messages.map((m) => (
                <div key={m.id} className={`msg ${m.mine ? "mine" : ""}`}>
                  <div className={`bubble ${m.mine ? "mine" : ""} ${m.deleted ? "deleted" : ""}`}>
                    {isGroup && !m.mine && <strong className="sender">{m.sender}</strong>}
                    {m.replyTo && !m.deleted && (
                      <div className="quote">
                        <strong>{m.replyTo.mine ? "You" : isGroup ? "Reply" : active.other.displayName}</strong>
                        <div>{m.replyTo.deleted ? "Message deleted" : m.replyTo.body}</div>
                      </div>
                    )}
                    {m.deleted ? <em>This message was deleted</em> : null}
                    {m.attachment && <AttachmentView a={m.attachment} />}
                    {!m.deleted && m.body}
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
                <div className="typing" aria-label="Someone is typing">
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
                  <strong>Replying to {replyTo.mine ? "yourself" : isGroup ? replyTo.sender : active.other.displayName}</strong>
                  <div className="text-muted">{replyTo.body.slice(0, 100) || (replyTo.attachment ? "Attachment" : "")}</div>
                </div>
                <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>
                  <X size={16} />
                </button>
              </div>
            )}
            <form className="composer" onSubmit={send}>
              <input
                ref={fileInput}
                type="file"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void sendFile(f, f.name);
                }}
              />
              {recording ? (
                <>
                  <span className="rec-live" role="status">
                    <i /> Recording… tap send to share
                  </span>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label="Cancel recording" onClick={cancelRecord}>
                    <X size={20} />
                  </button>
                  <button type="button" className="btn btn-primary btn-icon" aria-label="Send voice note" onClick={toggleRecord}>
                    <Send size={18} />
                  </button>
                </>
              ) : (
                <>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label="Attach a photo or file" disabled={busy} onClick={() => fileInput.current?.click()}>
                    <Paperclip size={20} strokeWidth={1.8} />
                  </button>
                  <input
                    className="input"
                    placeholder={busy ? "Uploading…" : `Message ${active.other.displayName.split(" ")[0]}`}
                    aria-label="Message"
                    value={draft}
                    maxLength={4000}
                    onChange={(e) => onType(e.target.value)}
                  />
                  {draft.trim() ? (
                    <button type="submit" className="btn btn-primary">
                      Send
                    </button>
                  ) : (
                    <button type="button" className="btn btn-ghost btn-icon" aria-label="Record a voice note" disabled={busy} onClick={toggleRecord}>
                      <Mic size={20} strokeWidth={1.8} />
                    </button>
                  )}
                </>
              )}
            </form>
            {showInfo && isGroup && activeId && (
              <GroupPanel
                convId={activeId}
                onClose={() => setShowInfo(false)}
                onChanged={loadConvs}
                onLeft={() => {
                  setShowInfo(false);
                  setActiveId(null);
                  setMobileOpen(false);
                  loadConvs();
                }}
              />
            )}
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
