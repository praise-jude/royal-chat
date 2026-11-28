"use client";

import { useState } from "react";
import { Megaphone, Plus } from "lucide-react";
import { channels, statuses } from "@/lib/data";
import Avatar from "./Avatar";

export default function UpdatesView() {
  const [seen, setSeen] = useState<Set<string>>(() => new Set(statuses.filter((s) => s.viewed).map((s) => s.id)));

  return (
    <section className="page" aria-labelledby="upd-title">
      <div className="pane-head">
        <h2 id="upd-title">Updates</h2>
      </div>
      <h3 className="section-label">Status</h3>
      <div className="status-row">
        <div className="status-item">
          <div className="avatar add" style={{ width: 56, height: 56 }} aria-hidden>
            <Plus size={22} />
          </div>
          <span>My status</span>
        </div>
        {statuses.map((s) => (
          <button
            key={s.id}
            type="button"
            className="status-item"
            onClick={() => setSeen((prev) => new Set(prev).add(s.id))}
            aria-label={`${s.name}'s status, ${seen.has(s.id) ? "viewed" : "new"}`}
          >
            <Avatar initials={s.initials} tone={s.tone} size={56} ring={seen.has(s.id) ? "seen" : "new"} />
            <span>{s.name}</span>
          </button>
        ))}
      </div>
      <h3 className="section-label">Channels</h3>
      <div className="rows" style={{ flex: "none" }}>
        {channels.map((c) => (
          <div key={c.id} className="row" style={{ cursor: "default" }}>
            <div className="avatar alt" style={{ width: 46, height: 46 }} aria-hidden>
              <Megaphone size={20} />
            </div>
            <div className="row-main">
              <div className="row-top">
                <span>{c.title}</span>
                <span className="row-time text-muted">{c.time}</span>
              </div>
              <div className="row-preview text-muted">{c.latest}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
