"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, CheckCheck, FileText, Phone, Search, SquarePen, Video } from "lucide-react";
import { chats as initialChats, type Chat, type Message } from "@/lib/data";

function Avatar({ chat, size }: { chat: Chat; size: number }) {
  const tone = chat.contact.tone ?? "";
  return (
    <div className="avatar-wrap" aria-hidden>
      <div className={`avatar ${tone}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.34) }}>
        {chat.contact.initials}
      </div>
      {chat.online && <span className="online-dot" />}
    </div>
  );
}

function Bubble({ m }: { m: Message }) {
  const mine = m.from === "me";
  if (m.kind === "file") {
    return (
      <div className={`file-card ${mine ? "mine" : ""}`}>
        <FileText size={28} strokeWidth={1.8} aria-hidden />
        <div>
          <div style={{ fontWeight: 600 }}>{m.name}</div>
          <div className="text-muted" style={{ fontSize: 12 }}>
            {m.size}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={`bubble ${mine ? "mine" : ""}`}>
      {m.text}
      {mine && (
        <div className="meta">
          {m.time}
          {m.read && <CheckCheck size={14} aria-label="Read" />}
        </div>
      )}
    </div>
  );
}

export default function ChatApp() {
  // No backend yet: conversations live in component state and reset on reload.
  const [chats, setChats] = useState<Chat[]>(initialChats);
  const [activeId, setActiveId] = useState<string>(initialChats[0].contact.id);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");

  const active = chats.find((c) => c.contact.id === activeId) ?? chats[0];

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? chats.filter((c) => c.contact.name.toLowerCase().includes(q)) : chats;
  }, [chats, query]);

  function openChat(id: string) {
    setActiveId(id);
    setMobileOpen(true);
    setChats((cs) => cs.map((c) => (c.contact.id === id ? { ...c, unread: 0 } : c)));
  }

  function send(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setChats((cs) =>
      cs.map((c) =>
        c.contact.id === activeId
          ? {
              ...c,
              preview: text,
              time: "Now",
              typing: false,
              messages: [
                ...c.messages,
                { id: `m${c.messages.length + 1}`, kind: "text", from: "me", text, time: "Now" },
              ],
            }
          : c,
      ),
    );
    setDraft("");
  }

  return (
    <div className="chats" data-open={mobileOpen}>
      <section className="list-pane" aria-label="Chat list">
        <div className="pane-head">
          <h2>Chats</h2>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="New chat" title="New chat (coming soon)" disabled>
            <SquarePen size={20} strokeWidth={1.8} />
          </button>
        </div>
        <div className="search" style={{ position: "relative" }}>
          <Search
            size={16}
            aria-hidden
            style={{ position: "absolute", left: 26, top: 22, opacity: 0.55 }}
          />
          <input
            className="input"
            style={{ paddingLeft: 32 }}
            placeholder="Search"
            aria-label="Search chats"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="rows">
          {visible.length === 0 && (
            <p className="text-muted" style={{ padding: 16 }}>
              No chats match “{query}”.
            </p>
          )}
          {visible.map((c) => (
            <button
              key={c.contact.id}
              type="button"
              className="row"
              aria-current={c.contact.id === activeId}
              onClick={() => openChat(c.contact.id)}
            >
              <Avatar chat={c} size={46} />
              <div className="row-main">
                <div className="row-top">
                  <span>{c.contact.name}</span>
                  <span className="row-time text-muted">{c.time}</span>
                </div>
                <div className="row-preview text-muted">{c.preview}</div>
              </div>
              {c.unread ? <span className="badge">{c.unread}</span> : null}
            </button>
          ))}
        </div>
      </section>

      <section className="convo" aria-label={`Conversation with ${active.contact.name}`}>
        <header className="convo-head">
          <button
            type="button"
            className="btn btn-ghost btn-icon back-btn"
            aria-label="Back to chats"
            onClick={() => setMobileOpen(false)}
          >
            <ArrowLeft size={20} />
          </button>
          <Avatar chat={active} size={38} />
          <div className="who">
            <strong>{active.contact.name}</strong>
            <div className="status-online">{active.online ? "online" : ""}</div>
          </div>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Voice call (coming soon)" disabled>
            <Phone size={20} strokeWidth={1.8} />
          </button>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Video call (coming soon)" disabled>
            <Video size={20} strokeWidth={1.8} />
          </button>
        </header>

        <div className="thread" role="log" aria-live="polite">
          {active.messages.map((m) => (
            <Bubble key={m.id} m={m} />
          ))}
          {active.typing && (
            <div className="typing" aria-label={`${active.contact.name} is typing`}>
              <i />
              <i />
              <i />
            </div>
          )}
        </div>

        <form className="composer" onSubmit={send}>
          <input
            className="input"
            placeholder={`Message ${active.contact.name.split(" ")[0]}`}
            aria-label="Message"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
            Send
          </button>
        </form>
      </section>
    </div>
  );
}
