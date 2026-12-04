"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, Trash2 } from "lucide-react";
import { api } from "@/lib/api";

type W = { id: number; word: string; phrase: boolean; language: string; category: string; severity: number; action: string; active: boolean };
type Verdict = { terms: string[]; category: string; severity: number; action: string; score: number; note: string; urgent: boolean; contextual: boolean } | null;

const LANGS: [string, string][] = [["any", "Any language"], ["en", "English"], ["pcm", "Nigerian Pidgin"], ["yo", "Yoruba"], ["ha", "Hausa"], ["ig", "Igbo"], ["fr", "French"], ["es", "Spanish"], ["ar", "Arabic"], ["zh", "Chinese"], ["de", "German"], ["pt", "Portuguese"]];
const CATS = ["profanity", "insult", "sexual", "hate", "threat", "selfharm", "scam"];
const ACTIONS: [string, string][] = [["warn", "Warn the person"], ["flag", "Flag for review"], ["hide", "Hide and escalate"], ["escalate", "Urgent safety review"]];
const SEV: [number, string][] = [[1, "Mild"], [2, "Medium"], [3, "Serious"]];

/** Royalman Safety Centre: manage the dictionary of blocked words and phrases, and try a sentence against it. */
export default function SafetyCentre() {
  const [words, setWords] = useState<W[]>([]);
  const [total, setTotal] = useState({ n: 0, on: 0 });
  const [q, setQ] = useState("");
  const [fl, setFl] = useState("");
  const [fc, setFc] = useState("");
  const [fa, setFa] = useState("");
  const [add, setAdd] = useState({ text: "", language: "en", category: "insult", severity: 2, action: "flag" });
  const [test, setTest] = useState("");
  const [verdict, setVerdict] = useState<{ v: Verdict; ran: boolean }>({ v: null, ran: false });
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    try {
      const r = await api<{ words: W[]; total: number; active: number }>(`/admin/safety/words?q=${encodeURIComponent(q)}&language=${fl}&category=${fc}&active=${fa}`);
      setWords(r.words);
      setTotal({ n: r.total, on: r.active });
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, [q, fl, fc, fa]);
  useEffect(() => {
    const t = setTimeout(() => void load(), 250);
    return () => clearTimeout(t);
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg("");
    try {
      await fn();
      setMsg(ok);
      await load();
    } catch (e) {
      setMsg((e as Error).message);
    }
  }
  const patch = (w: W, body: Record<string, unknown>, ok = "Saved.") => run(() => api(`/admin/safety/words/${w.id}`, { method: "PATCH", body }), ok);
  const sel = "input";

  return (
    <div style={{ display: "grid", gap: 14, maxWidth: 980 }}>
      <div className="biz-card">
        <strong>
          <ShieldAlert size={16} style={{ verticalAlign: "-3px" }} /> Royalman Safety Centre
        </strong>
        <small className="text-muted">
          The dictionary below is checked on <b>public</b> content: statuses, live chat, profiles, community posts and business listings (and social posts, comments and Reels captions when those are built). <b>Private chats are never scanned</b>: end-to-end encrypted or not, the server does not read them. They are only reviewed when a member reports a message.
        </small>
        <small className="text-muted">
          Nobody is banned automatically. <b>Warn</b>: the person is told to keep it respectful. <b>Flag</b>: it waits in the Flagged queue for a moderator. <b>Hide and escalate</b>: the post is hidden from others and flagged as serious. <b>Urgent</b>: threats and self-harm talk, admins are notified at once. Repeated abuse temporarily stops public posting for an hour. Quoted words, questions about a word, and jokes are treated more gently.
        </small>
      </div>
      {msg && <p role="status">{msg}</p>}

      <div className="biz-card">
        <strong>Try a sentence</strong>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input className="input" style={{ flex: 1, minWidth: 220 }} aria-label="Sentence to test" placeholder="Type a message to see what the Safety Centre would do (nothing is saved)" value={test} onChange={(e) => setTest(e.target.value)} />
          <button type="button" className="btn btn-secondary" disabled={!test.trim()} onClick={() => api<{ verdict: Verdict }>("/admin/safety/test", { body: { text: test } }).then((r) => setVerdict({ v: r.verdict, ran: true })).catch((e) => setMsg((e as Error).message))}>
            Test
          </button>
        </div>
        {verdict.ran && (
          <small style={{ display: "block" }}>
            {verdict.v
              ? `Found: ${verdict.v.terms.join(", ")} · ${verdict.v.category} · ${SEV.find((s) => s[0] === verdict.v!.severity)?.[1]} · action: ${ACTIONS.find((a) => a[0] === verdict.v!.action)?.[1]}${verdict.v.note ? ` (${verdict.v.note})` : ""}${verdict.v.urgent ? " · URGENT" : ""}`
              : "Clean: nothing found."}
          </small>
        )}
      </div>

      <form
        className="biz-card"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api<{ added: number; total: number }>("/admin/safety/words", { body: add }).then((r) => { setAdd({ ...add, text: "" }); setMsg(`${r.added} added${r.total > r.added ? ` (${r.total - r.added} were already there)` : ""}.`); }), "");
        }}
      >
        <strong>Add words or phrases</strong>
        <textarea className="input" rows={5} maxLength={50000} aria-label="Words to add" placeholder={"Type or paste as many as you like, separated by commas or new lines.\nA phrase can have spaces, for example: shut up, go to hell"} value={add.text} onChange={(e) => setAdd({ ...add, text: e.target.value })} style={{ resize: "vertical" }} />
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select className={sel} aria-label="Language" value={add.language} onChange={(e) => setAdd({ ...add, language: e.target.value })}>
            {LANGS.map(([c, n]) => (
              <option key={c} value={c}>
                {n}
              </option>
            ))}
          </select>
          <select className={sel} aria-label="Category" value={add.category} onChange={(e) => setAdd({ ...add, category: e.target.value })}>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select className={sel} aria-label="Severity" value={add.severity} onChange={(e) => setAdd({ ...add, severity: Number(e.target.value) })}>
            {SEV.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
          <select className={sel} aria-label="Action" value={add.action} onChange={(e) => setAdd({ ...add, action: e.target.value })}>
            {ACTIONS.map(([v, n]) => (
              <option key={v} value={v}>
                {n}
              </option>
            ))}
          </select>
          <button type="submit" className="btn btn-primary" disabled={add.text.trim().length < 2}>
            Add
          </button>
        </div>
        <small className="text-muted">Up to 500 at a time. Capital letters, repeated letters, spaces between letters and number or symbol swaps (like f.u.c.k or sh1t) are caught automatically, so you only add the plain word.</small>
      </form>

      <div>
        <strong>
          Dictionary · {total.on} on of {total.n}
        </strong>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "8px 0" }}>
          <input className="input" style={{ flex: 1, minWidth: 160 }} aria-label="Search the dictionary" placeholder="Search words" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={sel} aria-label="Filter by language" value={fl} onChange={(e) => setFl(e.target.value)}>
            <option value="">All languages</option>
            {LANGS.map(([c, n]) => (
              <option key={c} value={c}>
                {n}
              </option>
            ))}
          </select>
          <select className={sel} aria-label="Filter by category" value={fc} onChange={(e) => setFc(e.target.value)}>
            <option value="">All categories</option>
            {CATS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select className={sel} aria-label="Filter by status" value={fa} onChange={(e) => setFa(e.target.value)}>
            <option value="">On and off</option>
            <option value="1">On only</option>
            <option value="0">Off only</option>
          </select>
        </div>
        <div className="admin-table">
          {words.length === 0 && <p className="text-muted">No words match.</p>}
          {words.map((w) => (
            <div key={w.id} className="admin-user" style={{ opacity: w.active ? 1 : 0.55 }}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>
                  {w.word} {w.phrase && <span className="text-muted">(phrase)</span>}
                </strong>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                  <select className={sel} aria-label={`Language of ${w.word}`} value={w.language} onChange={(e) => patch(w, { language: e.target.value })}>
                    {LANGS.map(([c, n]) => (
                      <option key={c} value={c}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <select className={sel} aria-label={`Category of ${w.word}`} value={w.category} onChange={(e) => patch(w, { category: e.target.value })}>
                    {CATS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                  <select className={sel} aria-label={`Severity of ${w.word}`} value={w.severity} onChange={(e) => patch(w, { severity: Number(e.target.value) })}>
                    {SEV.map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <select className={sel} aria-label={`Action for ${w.word}`} value={w.action} onChange={(e) => patch(w, { action: e.target.value })}>
                    {ACTIONS.map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="admin-actions">
                <button type="button" className="btn btn-ghost" onClick={() => { const nw = window.prompt("Change the word or phrase", w.word); if (nw && nw.trim()) void patch(w, { word: nw }); }}>
                  Edit
                </button>
                <button type="button" className="btn btn-secondary" aria-pressed={w.active} onClick={() => patch(w, { active: !w.active }, w.active ? "Switched off." : "Switched on.")}>
                  {w.active ? "Switch off" : "Switch on"}
                </button>
                <button type="button" className="btn btn-ghost btn-icon" aria-label={`Delete ${w.word}`} onClick={() => window.confirm(`Delete "${w.word}" from the dictionary?`) && void run(() => api(`/admin/safety/words/${w.id}`, { method: "DELETE" }), "Deleted.")}>
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
