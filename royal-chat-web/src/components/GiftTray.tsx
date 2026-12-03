"use client";

import { useEffect, useState } from "react";
import { Coins } from "lucide-react";
import { api, type Wallet } from "@/lib/api";

/** Pick a gift (flower, diamond, crown…) and send it. Costs coins; claim free coins every day. */
export default function GiftTray({ toUserId, toName, conversationId, liveId, compact, onSent }: { toUserId: string; toName: string; conversationId?: string; liveId?: string; compact?: boolean; onSent?: (label: string) => void }) {
  const [w, setW] = useState<Wallet | null>(null);
  const [qty, setQty] = useState(1);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Wallet>("/wallet").then(setW).catch(() => {});
  }, []);

  async function send(giftId: string) {
    setBusy(true);
    setMsg("");
    try {
      const r = await api<{ coins: number; label: string }>("/gifts", { body: { toUserId, gift: giftId, qty, conversationId, liveId } });
      setW((x) => (x ? { ...x, coins: r.coins } : x));
      setMsg(`Sent to ${toName.split(" ")[0]}!`);
      onSent?.(r.label);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setBusy(false);
  }

  async function claim() {
    try {
      const r = await api<{ coins: number; claimed: number }>("/wallet/daily", { body: {} });
      setW((x) => (x ? { ...x, coins: r.coins, canClaim: false } : x));
      setMsg(`+${r.claimed} free coins!`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  return (
    <div className={`gift-tray ${compact ? "compact" : ""}`}>
      <div className="gift-head">
        <span className="gift-coins">
          <Coins size={16} /> {w?.coins ?? "…"} coins
        </span>
        {w?.canClaim && (
          <button type="button" className="btn btn-secondary" onClick={claim}>
            Claim +{w.dailyCoins} free
          </button>
        )}
        <span className="gift-qty" role="group" aria-label="How many">
          {[1, 5, 10].map((n) => (
            <button key={n} type="button" aria-pressed={qty === n} onClick={() => setQty(n)}>
              ×{n}
            </button>
          ))}
        </span>
      </div>
      <div className="gift-grid">
        {w?.gifts.map((g) => (
          <button key={g.id} type="button" className="gift-item" disabled={busy || (w.coins ?? 0) < g.cost * qty} onClick={() => send(g.id)} aria-label={`Send ${g.name} for ${g.cost * qty} coins`}>
            <span className="gift-emoji">{g.emoji}</span>
            <small>{g.name}</small>
            <b>{g.cost * qty}</b>
          </button>
        ))}
      </div>
      {msg && (
        <p role="status" className="text-muted" style={{ margin: "8px 0 0" }}>
          {msg}
        </p>
      )}
    </div>
  );
}
