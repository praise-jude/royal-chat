"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import Avatar from "@/components/Avatar";
import VerifiedBadge from "@/components/VerifiedBadge";
import { api, type Person } from "@/lib/api";

type Data = { incoming: Person[]; outgoing: Person[]; friends: Person[] };
type Follow = { following: Person[]; followers: Person[] };

/** Friend requests waiting for me, my friends, and requests I sent. */
export default function FriendsPanel({ onClose, onOpenProfile, onChanged }: { onClose: () => void; onOpenProfile: (id: string) => void; onChanged?: () => void }) {
  const [d, setD] = useState<Data | null>(null);
  const [f, setF] = useState<Follow>({ following: [], followers: [] });
  const load = useCallback(() => {
    api<Data>("/friends").then(setD).catch(() => setD({ incoming: [], outgoing: [], friends: [] }));
    api<Follow>("/follow").then(setF).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function answer(id: string, action: "accept" | "decline") {
    await api(`/friends/${id}`, { method: "PUT", body: { action } }).catch(() => {});
    load();
    onChanged?.();
  }

  const Row = ({ u, children }: { u: Person; children?: React.ReactNode }) => (
    <div className="row" style={{ cursor: "default" }}>
      <button type="button" onClick={() => onOpenProfile(u.id)} style={{ all: "unset", cursor: "pointer", display: "flex", gap: 12, alignItems: "center", flex: 1, minWidth: 0 }}>
        <Avatar name={u.displayName} size={42} userId={u.id} v={u.avatarV} />
        <span className="row-main">
          <span className="row-top">
            <span>
              {u.displayName}
              {u.verified && <VerifiedBadge />}
            </span>
          </span>
          <span className="row-preview text-muted">@{u.username}</span>
        </span>
      </button>
      {children}
    </div>
  );

  return (
    <aside className="group-panel" aria-label="Friends" style={{ position: "fixed", zIndex: 40 }}>
      <div className="pane-head">
        <h2>Friends</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close friends" onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      {d && (
        <div className="group-body">
          {d.incoming.length > 0 && (
            <>
              <h4 className="text-muted" style={{ padding: "8px 16px 0" }}>Friend requests</h4>
              {d.incoming.map((u) => (
                <Row key={u.id} u={u}>
                  <button type="button" className="btn btn-primary btn-icon" aria-label={`Accept ${u.displayName}`} onClick={() => answer(u.id, "accept")}>
                    <Check size={16} />
                  </button>
                  <button type="button" className="btn btn-ghost btn-icon" aria-label={`Decline ${u.displayName}`} onClick={() => answer(u.id, "decline")}>
                    <X size={16} />
                  </button>
                </Row>
              ))}
            </>
          )}
          <h4 className="text-muted" style={{ padding: "12px 16px 0" }}>{d.friends.length} friend{d.friends.length === 1 ? "" : "s"}</h4>
          {d.friends.length === 0 && <p className="text-muted" style={{ padding: "0 16px" }}>No friends yet. Open someone’s profile and tap Add friend.</p>}
          {d.friends.map((u) => (
            <Row key={u.id} u={u} />
          ))}
          {f.following.length > 0 && (
            <>
              <h4 className="text-muted" style={{ padding: "12px 16px 0" }}>Following ({f.following.length})</h4>
              {f.following.map((u) => (
                <Row key={u.id} u={u}>
                  <button type="button" className="btn btn-ghost" onClick={() => api(`/follow/${u.id}`, { method: "DELETE" }).then(load)}>
                    Unfollow
                  </button>
                </Row>
              ))}
            </>
          )}
          {f.followers.length > 0 && (
            <>
              <h4 className="text-muted" style={{ padding: "12px 16px 0" }}>Followers ({f.followers.length})</h4>
              {f.followers.map((u) => (
                <Row key={u.id} u={u} />
              ))}
            </>
          )}
          {d.outgoing.length > 0 && (
            <>
              <h4 className="text-muted" style={{ padding: "12px 16px 0" }}>Sent requests</h4>
              {d.outgoing.map((u) => (
                <Row key={u.id} u={u}>
                  <button type="button" className="btn btn-ghost" onClick={() => api(`/friends/${u.id}`, { method: "DELETE" }).then(load)}>
                    Cancel
                  </button>
                </Row>
              ))}
            </>
          )}
        </div>
      )}
    </aside>
  );
}
