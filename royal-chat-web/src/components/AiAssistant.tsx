"use client";

import { useState } from "react";
import { Send, Sparkles } from "lucide-react";
import { aiFallback, aiThread, type AiMessage } from "@/lib/data";

export default function AiAssistant() {
  const [thread, setThread] = useState<AiMessage[]>(aiThread);
  const [draft, setDraft] = useState("");

  function ask(e: React.FormEvent) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const n = thread.length;
    setThread([
      ...thread,
      { id: `u${n}`, from: "user", text },
      { id: `a${n}`, from: "ai", text: aiFallback },
    ]);
    setDraft("");
  }

  return (
    <section className="page ai" aria-label="Royal AI">
      <header className="convo-head">
        <div
          className="avatar"
          style={{ width: 38, height: 38, background: "var(--color-accent)", color: "#f8f4f4" }}
          aria-hidden
        >
          <Sparkles size={18} />
        </div>
        <div className="who">
          <strong>Royal AI</strong>
          <div className="status-online">Private to you</div>
        </div>
      </header>
      <div className="thread" role="log" aria-live="polite">
        {thread.map((m) => (
          <div key={m.id} className={`bubble ${m.from === "user" ? "mine" : ""}`}>
            {m.text}
            {m.bullets && (
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {m.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            )}
            {m.caption && (
              <div className="meta" style={{ justifyContent: "flex-start" }}>
                {m.caption}
              </div>
            )}
          </div>
        ))}
      </div>
      <form className="composer" onSubmit={ask}>
        <input
          className="input"
          placeholder="Ask Royal AI anything"
          aria-label="Ask Royal AI"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="submit" className="btn btn-primary" disabled={!draft.trim()} aria-label="Send">
          <Send size={18} />
        </button>
      </form>
    </section>
  );
}
