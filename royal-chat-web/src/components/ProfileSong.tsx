"use client";

import { useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

/** A clear play / pause button for someone's profile song, with a progress bar. */
export default function ProfileSong({ src, title }: { src: string; title: string }) {
  const a = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState("");
  function toggle() {
    const el = a.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => setErr("Couldn't play this song. Try again."));
    else el.pause();
  }
  return (
    <div style={{ display: "grid", gap: 6, padding: 12, borderRadius: 16, background: "rgba(255,255,255,.08)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button type="button" className="btn btn-primary btn-icon" aria-label={playing ? `Pause ${title}` : `Play ${title}`} onClick={toggle} style={{ width: 44, height: 44, borderRadius: "50%", flexShrink: 0 }}>
          {playing ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <div style={{ minWidth: 0, flex: 1 }}>
          <strong style={{ display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>🎵 {title}</strong>
          <small className="text-muted">{playing ? "Playing…" : "Tap play to listen"}</small>
        </div>
      </div>
      <div className="gate-bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </div>
      {err && <small role="alert" style={{ color: "var(--danger)" }}>{err}</small>}
      <audio
        ref={a}
        src={src}
        preload="none"
        onPlay={() => { setPlaying(true); setErr(""); }}
        onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setPct(0); }}
        onTimeUpdate={(e) => setPct(e.currentTarget.duration ? (e.currentTarget.currentTime / e.currentTarget.duration) * 100 : 0)}
        onError={() => setErr("This song couldn't be loaded.")}
      />
    </div>
  );
}
