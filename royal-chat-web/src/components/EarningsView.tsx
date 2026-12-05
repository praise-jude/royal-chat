"use client";

import { useEffect, useState } from "react";
import { api, shortTime } from "@/lib/api";

type Data = {
  today: number;
  week: number;
  month: number;
  total: number;
  gifts: number;
  spent: number;
  supporters: { id: string; name: string; coins: number }[];
  history: { id: string; emoji: string; gift: string; qty: number; coins: number; from: string; where: string; at: string }[];
};

/** Creator earnings: the gifts you received (in coins), your best supporters this week, and your recent gift history. Only you can see this page. */
export default function EarningsView() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [board, setBoard] = useState<{ period: "day" | "week"; top: { id: string; name: string; coins: number }[] } | null>(null);
  const [period, setPeriod] = useState<"day" | "week">("week");
  useEffect(() => {
    api<Data>("/me/earnings").then(setD).catch((e) => setErr((e as Error).message));
  }, []);
  useEffect(() => {
    let live = true;
    api<{ period: "day" | "week"; top: { id: string; name: string; coins: number }[] }>(`/gifts/board?period=${period}`)
      .then((r) => live && setBoard(r))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [period]);
  return (
    <section className="page" style={{ padding: 16, overflowY: "auto", display: "grid", gap: 16, alignContent: "start" }} aria-labelledby="earn-title">
      <header>
        <h2 id="earn-title" style={{ margin: 0 }}>💎 Creator earnings</h2>
        <p className="text-muted" style={{ margin: "4px 0 0" }}>Gifts people send you on your lives and profile. Amounts are in Royal coins. Paying coins out as money is not switched on yet.</p>
      </header>
      {err && <p role="alert">{err}</p>}
      {!d && !err && <p className="text-muted">Loading…</p>}
      {d && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 8 }}>
            {[
              ["Today", d.today],
              ["This week", d.week],
              ["This month", d.month],
              ["All time", d.total],
              ["Gifts received", d.gifts],
              ["Coins you gave", d.spent],
            ].map(([k, v]) => (
              <div key={k as string} className="biz-card" style={{ padding: 12 }}>
                <small className="text-muted">{k}</small>
                <strong style={{ fontSize: 24 }}>{(v as number).toLocaleString()}</strong>
              </div>
            ))}
          </div>

          <div>
            <strong>Your best supporters this week</strong>
            {d.supporters.length === 0 && <p className="text-muted">No gifts yet this week. Go live and share it!</p>}
            {d.supporters.map((s, i) => (
              <div key={s.id} style={{ display: "flex", gap: 8, padding: "6px 0" }}>
                <span style={{ width: 28 }}>{["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`}</span>
                <span style={{ flex: 1 }}>{s.name}</span>
                <b>💎 {s.coins}</b>
              </div>
            ))}
          </div>

          <div>
            <strong>Gift history</strong>
            {d.history.length === 0 && <p className="text-muted">Nothing yet.</p>}
            {d.history.map((h) => (
              <div key={h.id} style={{ display: "flex", gap: 8, padding: "6px 0", alignItems: "center" }}>
                <span style={{ fontSize: 22 }}>{h.emoji}</span>
                <span style={{ flex: 1 }}>
                  {h.from} sent {h.qty > 1 ? `${h.qty} × ` : "a "}
                  {h.gift}
                  <small className="text-muted" style={{ display: "block" }}>
                    {h.where === "live" ? "On a live" : h.where === "chat" ? "In a chat" : "On your profile"} · {shortTime(h.at)}
                  </small>
                </span>
                <b>+{h.coins}</b>
              </div>
            ))}
          </div>
        </>
      )}

      <div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <strong style={{ flex: 1 }}>Top supporters across Royal Chat</strong>
          {(["day", "week"] as const).map((k) => (
            <button key={k} type="button" className="btn btn-secondary" aria-pressed={period === k} style={period === k ? { background: "rgba(111,140,255,.35)" } : undefined} onClick={() => setPeriod(k)}>
              {k === "day" ? "Today" : "This week"}
            </button>
          ))}
        </div>
        {board?.top.length === 0 && <p className="text-muted">No gifts yet.</p>}
        {board?.top.map((s, i) => (
          <div key={s.id} style={{ display: "flex", gap: 8, padding: "6px 0" }}>
            <span style={{ width: 28 }}>{["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`}</span>
            <span style={{ flex: 1 }}>{s.name}</span>
            <b>💎 {s.coins}</b>
          </div>
        ))}
      </div>
    </section>
  );
}
