import { Phone, PhoneMissed, Video } from "lucide-react";
import { calls } from "@/lib/data";
import Avatar from "./Avatar";

export default function CallsView() {
  return (
    <section className="page" aria-labelledby="calls-title">
      <div className="pane-head">
        <h2 id="calls-title">Calls</h2>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="New call (coming soon)" disabled>
          <Phone size={20} strokeWidth={1.8} />
        </button>
      </div>
      <div className="rows">
        {calls.map((c) => (
          <div key={c.id} className="row" style={{ cursor: "default" }}>
            <Avatar initials={c.initials} tone={c.tone} size={46} />
            <div className="row-main">
              <div className="row-top">
                <span>{c.name}</span>
              </div>
              <div
                className={`row-preview ${c.missed ? "" : "text-muted"}`}
                style={c.missed ? { color: "var(--color-accent-text)" } : undefined}
              >
                {c.missed && <PhoneMissed size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 4 }} />}
                {c.detail} · {c.when}
              </div>
            </div>
            <span className="text-muted" title={c.video ? "Video" : "Voice"}>
              {c.video ? <Video size={20} strokeWidth={1.8} /> : <Phone size={20} strokeWidth={1.8} />}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}
