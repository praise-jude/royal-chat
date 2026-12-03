"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Flag, Gift, MessageCircle, Radio, UserCheck, UserPlus, UserX, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import GiftTray from "@/components/GiftTray";
import VerifiedBadge from "@/components/VerifiedBadge";
import { api, money, type Biz, type CatalogItem, type PublicProfile } from "@/lib/api";

/** A member's profile: photo, about, picture gallery, profile song, gifts received, and actions (message, friend, gift). */
export default function MemberProfile({ userId, onClose, onMessage }: { userId: string; onClose: () => void; onMessage?: (username: string, text?: string) => void }) {
  const [biz, setBiz] = useState<{ business: Biz | null; items?: CatalogItem[] } | null>(null);
  const [p, setP] = useState<PublicProfile | null>(null);
  const [err, setErr] = useState("");
  const [showGifts, setShowGifts] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("Spam");
  const [note, setNote] = useState("");
  const [big, setBig] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ business: Biz | null; items?: CatalogItem[] }>(`/users/${userId}/business`).then(setBiz).catch(() => {});
    api<PublicProfile>(`/users/${userId}/profile`).then(setP).catch((e) => setErr((e as Error).message));
  }, [userId]);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function friendAction() {
    if (!p) return;
    try {
      if (p.friend === "none") await api("/friends", { body: { toUserId: p.id } });
      else if (p.friend === "received") await api(`/friends/${p.id}`, { method: "PUT", body: { action: "accept" } });
      else if (window.confirm(p.friend === "friends" ? `Remove ${p.displayName} from your friends?` : "Cancel your friend request?")) await api(`/friends/${p.id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function toggleFollow() {
    if (!p) return;
    try {
      await api(`/follow/${p.id}`, { method: p.iFollow ? "DELETE" : "PUT" });
      load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  async function report() {
    if (!p) return;
    try {
      await api("/reports", { body: { userId: p.id, reason, details: note } });
      setReporting(false);
      setNote("");
      setErr("");
      window.alert("Thanks. The admins will look into it.");
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const FriendIcon = p?.friend === "friends" ? UserCheck : p?.friend === "sent" ? UserX : UserPlus;
  const friendLabel = !p ? "" : p.friend === "friends" ? "Friends ✓" : p.friend === "sent" ? "Request sent (cancel)" : p.friend === "received" ? "Accept friend request" : "Add friend";

  return (
    <aside className="group-panel member-profile" aria-label="Member profile" style={{ position: "fixed", zIndex: 45 }}>
      <div className="pane-head">
        <h2>Profile</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close profile" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {err && <p role="alert" style={{ padding: "0 16px", color: "var(--danger)" }}>{err}</p>}
      {p && (
        <div className="group-body" style={{ padding: 16, display: "grid", gap: 14 }}>
          <div style={{ display: "grid", placeItems: "center", gap: 6, textAlign: "center" }}>
            <Avatar name={p.displayName} size={104} userId={p.id} v={p.avatarV} />
            <h3 style={{ margin: 0 }}>
              {p.displayName}
              {p.verified && <VerifiedBadge size={18} />}
            </h3>
            <span className="text-muted">
              @{p.username}
              {p.gender === "male" ? " · ♂" : p.gender === "female" ? " · ♀" : ""}
              {p.premium ? " · 👑 Premium" : ""}
            </span>
            {p.birthday && (
              <span className="text-muted" style={{ fontSize: 13 }}>
                {p.birthdayToday ? "🎂 Birthday today! " : "🎂 "}
                {new Date(`2000-${p.birthday}T12:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "long" })}
              </span>
            )}
            {p.about && <p style={{ margin: 0 }}>{p.about}</p>}
            <span className="text-muted" style={{ fontSize: 13 }}>
              <b style={{ color: "var(--color-text)" }}>{p.followers}</b> follower{p.followers === 1 ? "" : "s"} · <b style={{ color: "var(--color-text)" }}>{p.following}</b> following
            </span>
            {p.liveId && (
              <a className="btn btn-primary" href={`/live?watch=${p.liveId}`}>
                <Radio size={16} /> Watch live now
              </a>
            )}
          </div>

          {!p.me && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              {onMessage && (
                <button type="button" className="btn btn-primary" onClick={() => onMessage(p.username)}>
                  <MessageCircle size={16} /> Message
                </button>
              )}
              <button type="button" className={`btn ${p.iFollow ? "btn-secondary" : "btn-primary"}`} aria-pressed={p.iFollow} onClick={toggleFollow}>
                {p.iFollow ? "Following ✓" : "Follow"}
              </button>
              <button type="button" className="btn btn-secondary" onClick={friendAction}>
                <FriendIcon size={16} /> {friendLabel}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => setShowGifts((v) => !v)}>
                <Gift size={16} /> Send a gift
              </button>
            </div>
          )}
          {!p.me && (
            <div style={{ textAlign: "center" }}>
              <button type="button" className="btn btn-ghost" onClick={() => setReporting((v) => !v)}>
                <Flag size={14} /> Report
              </button>
            </div>
          )}
          {reporting && (
            <div style={{ display: "grid", gap: 8 }}>
              <select className="input" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)}>
                {["Spam", "Harassment", "Scam or fraud", "Inappropriate content", "Fake account", "Other"].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
              <input className="input" aria-label="Details" placeholder="Tell us more (optional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
              <button type="button" className="btn btn-primary" onClick={report}>
                Send report
              </button>
            </div>
          )}
          {showGifts && !p.me && <GiftTray toUserId={p.id} toName={p.displayName} compact onSent={load} />}
          {p.blocked && (
            <p className="text-muted" style={{ textAlign: "center" }}>
              <Ban size={14} /> You blocked this person.
            </p>
          )}

          {biz?.business && (
            <section className="biz-card" aria-label="Business">
              <h4 className="text-muted" style={{ margin: 0 }}>🏪 Business · {biz.business.category}</h4>
              <strong style={{ fontSize: 17 }}>{biz.business.name}</strong>
              {biz.business.description && <span>{biz.business.description}</span>}
              {biz.business.address && <small className="text-muted">📍 {biz.business.address}</small>}
              {biz.business.hours && <small className="text-muted">🕒 {biz.business.hours}</small>}
              {biz.business.website && (
                <a href={biz.business.website} target="_blank" rel="noopener noreferrer nofollow" style={{ color: "#9fb1ff", wordBreak: "break-all" }}>
                  {biz.business.website}
                </a>
              )}
            </section>
          )}
          {biz?.business && (biz.items?.length ?? 0) > 0 && (
            <section>
              <h4 className="text-muted">Catalogue</h4>
              <div className="catalog-grid">
                {biz.items!.map((it) => (
                  <div key={it.id} className={`catalog-card ${it.available ? "" : "sold"}`}>
                    <span className="catalog-img">
                      {it.photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/catalog/${it.id}/photo`} alt={it.name} loading="lazy" />
                      ) : (
                        <span style={{ fontSize: 28 }}>🛍️</span>
                      )}
                    </span>
                    <strong>{it.name}</strong>
                    <span className="text-muted">{money(it.price, it.currency)}</span>
                    {it.description && <small className="text-muted">{it.description}</small>}
                    {onMessage && !p.me && it.available && (
                      <button type="button" className="btn btn-secondary" onClick={() => onMessage(p.username, `Hi! I'm interested in “${it.name}” (${money(it.price, it.currency)}). Is it available?`)}>
                        Ask about this
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {p.gifts.length > 0 && (
            <section>
              <h4 className="text-muted">Gifts received</h4>
              <div className="gift-received">
                {p.gifts.map((g) => (
                  <span key={g.id} title={g.name}>
                    {g.emoji} <b>{g.count}</b>
                  </span>
                ))}
              </div>
            </section>
          )}

          {p.music && (
            <section>
              <h4 className="text-muted">Profile song</h4>
              <p style={{ margin: "0 0 6px" }}>🎵 {p.music.title}</p>
              <audio controls preload="none" src={`/api/users/${p.id}/music`} style={{ width: "100%" }} aria-label={`Profile song: ${p.music.title}`} />
            </section>
          )}

          {p.gallery.length > 0 && (
            <section>
              <h4 className="text-muted">Pictures</h4>
              <div className="gallery-grid">
                {p.gallery.map((g) => (
                  <button key={g.id} type="button" onClick={() => setBig(g.id)} aria-label={g.caption || "Open picture"}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/api/gallery/${g.id}`} alt={g.caption || "Profile picture"} loading="lazy" />
                  </button>
                ))}
              </div>
            </section>
          )}
          {!p.gallery.length && !p.music && !p.gifts.length && <p className="text-muted" style={{ textAlign: "center" }}>Nothing shared yet.</p>}
        </div>
      )}
      {big && (
        <div className="lightbox" role="dialog" aria-label="Picture" onClick={() => setBig(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/gallery/${big}`} alt="" />
        </div>
      )}
    </aside>
  );
}
