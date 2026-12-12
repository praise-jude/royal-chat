"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import Avatar from "@/components/Avatar";
import { api } from "@/lib/api";

type Person = { id: string; displayName: string; avatarV?: number };

/** Pick people to call: your friends and the people you already chat with. */
export default function PeoplePicker({ title, confirm, max, exclude = [], onPick, onClose }: { title: string; confirm: string; max: number; exclude?: string[]; onPick: (ids: string[]) => void; onClose: () => void }) {
  const [people, setPeople] = useState<Person[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [q, setQ] = useState("");
  useEffect(() => {
    Promise.all([
      api<{ friends: Person[] }>("/friends").then((r) => r.friends).catch(() => [] as Person[]),
      api<{ conversations: { kind: string; other: Person }[] }>("/conversations")
        .then((r) => r.conversations.filter((c) => c.kind === "direct").map((c) => c.other))
        .catch(() => [] as Person[]),
    ]).then(([a, b]) => {
      const all = new Map<string, Person>();
      for (const p of [...a, ...b]) all.set(p.id, p);
      setPeople([...all.values()].sort((x, y) => x.displayName.localeCompare(y.displayName)));
    });
  }, []);
  const list = (people ?? []).filter((p) => !exclude.includes(p.id) && p.displayName.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div role="dialog" aria-label={title} style={{ position: "fixed", inset: 0, zIndex: 130, background: "rgba(2,2,20,.7)", display: "grid", placeItems: "center", padding: 16 }}>
      <div style={{ width: "min(420px, 100%)", maxHeight: "80vh", display: "grid", gridTemplateRows: "auto auto 1fr auto", gap: 10, padding: 16, borderRadius: 20, background: "#0e1035", color: "#fff", border: "1px solid rgba(255,255,255,.15)" }}>
        <div style={{ display: "flex", alignItems: "center" }}>
          <strong style={{ flex: 1 }}>{title}</strong>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <input className="input" aria-label="Search people" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ overflowY: "auto", minHeight: 0 }}>
          {people === null && <p className="text-muted">Loading…</p>}
          {people !== null && list.length === 0 && <p className="text-muted">Nobody to add yet. Add friends or start a chat with someone first.</p>}
          {list.map((p) => {
            const on = chosen.includes(p.id);
            return (
              <button key={p.id} type="button" aria-pressed={on} onClick={() => setChosen((c) => (on ? c.filter((x) => x !== p.id) : c.length < max ? [...c, p.id] : c))} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 10, alignItems: "center", padding: "8px 4px", width: "100%", boxSizing: "border-box" }}>
                <Avatar name={p.displayName} size={38} userId={p.id} v={p.avatarV} />
                <span style={{ flex: 1 }}>{p.displayName}</span>
                <span aria-hidden style={{ width: 22, height: 22, borderRadius: 11, display: "grid", placeItems: "center", background: on ? "#3ddc84" : "rgba(255,255,255,.15)", color: "#03210f", fontSize: 14 }}>
                  {on ? "✓" : ""}
                </span>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn btn-primary" disabled={!chosen.length} onClick={() => onPick(chosen)}>
          {confirm}
          {chosen.length ? ` (${chosen.length})` : ""}
        </button>
      </div>
    </div>
  );
}
