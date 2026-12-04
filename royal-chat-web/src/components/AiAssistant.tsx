"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, Send, Sparkles } from "lucide-react";
import { ApiError, api } from "@/lib/api";

type Msg = { role: "user" | "assistant"; content: string; error?: boolean };
const KEY = "rc-ai-thread";
const IDEAS = ["Write a polite reply to a customer", "Translate “good morning, how are you?” to Yoruba", "Explain how interest works, simply", "Help me write a post for my business"];

/** Royal AI: a real assistant. What you type here is sent to the AI service to get an answer; your chats are never shared. */
export default function AiAssistant() {
  const [thread, setThread] = useState<Msg[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      try {
        setThread(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
      } catch {
        /* start fresh */
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight });
    try {
      localStorage.setItem(KEY, JSON.stringify(thread.filter((m) => !m.error).slice(-40)));
    } catch {
      /* private mode */
    }
  }, [thread, busy]);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    const next: Msg[] = [...thread.filter((m) => !m.error), { role: "user", content: q }];
    setThread(next);
    setDraft("");
    setBusy(true);
    try {
      const r = await api<{ reply: string; left: number }>("/ai/chat", { body: { messages: next.slice(-12).map((m) => ({ role: m.role, content: m.content })) } });
      setThread([...next, { role: "assistant", content: r.reply }]);
      setLeft(r.left);
    } catch (e) {
      setThread([...next, { role: "assistant", content: e instanceof ApiError ? e.message : "Couldn't reach Royal AI. Check your connection and try again.", error: true }]);
    }
    setBusy(false);
  }

  return (
    <section className="page ai" aria-label="Royal AI">
      <header className="convo-head">
        <div className="avatar" style={{ width: 38, height: 38, background: "var(--color-accent)", color: "#f8f4f4" }} aria-hidden>
          <Sparkles size={18} />
        </div>
        <div className="who">
          <strong>Royal AI</strong>
          <div className="status-online">Ask anything · your chats stay private</div>
        </div>
        {thread.length > 0 && (
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Start a new chat" title="New chat" onClick={() => { setThread([]); setLeft(null); }}>
            <RotateCcw size={18} />
          </button>
        )}
      </header>
      <div className="thread" role="log" aria-live="polite" ref={box}>
        {thread.length === 0 && (
          <div style={{ display: "grid", gap: 10, padding: "8px 4px" }}>
            <p className="text-muted" style={{ margin: 0 }}>
              Hi! I can write and rewrite messages, translate (including Yoruba, Hausa, Igbo and Pidgin), explain things and help with homework or your business.
            </p>
            <small className="text-muted">What you type here is sent to our AI service to get an answer. Your Royal Chat messages, contacts and files are never shared with it.</small>
            <div className="chat-tabs" role="group" aria-label="Ideas">
              {IDEAS.map((i) => (
                <button key={i} type="button" onClick={() => ask(i)}>
                  {i}
                </button>
              ))}
            </div>
          </div>
        )}
        {thread.map((m, i) => (
          <div key={i} className={`bubble ${m.role === "user" ? "mine" : ""}`} style={{ whiteSpace: "pre-wrap", ...(m.error ? { color: "#ff9aa5" } : {}) }}>
            {m.content}
          </div>
        ))}
        {busy && (
          <div className="typing" aria-label="Royal AI is thinking">
            <i />
            <i />
            <i />
          </div>
        )}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); void ask(draft); }}>
        <input className="input" placeholder="Ask Royal AI anything" aria-label="Ask Royal AI" value={draft} maxLength={2000} onChange={(e) => setDraft(e.target.value)} />
        <button type="submit" className="btn btn-primary" disabled={!draft.trim() || busy} aria-label="Send">
          <Send size={18} />
        </button>
      </form>
      {left !== null && left <= 10 && <small className="text-muted" style={{ textAlign: "center", paddingBottom: 6 }}>{left} free questions left today</small>}
    </section>
  );
}
