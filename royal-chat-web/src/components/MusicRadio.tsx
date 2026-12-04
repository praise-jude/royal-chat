"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Music2, Pause, Play, SkipForward, Trash2, Upload, Volume2 } from "lucide-react";
import { ApiError, api } from "@/lib/api";

type Now = { id: string; title: string; artist: string; uploader: string; durationMs: number; startedAt: number; positionMs: number };
type Radio = { now: Now | null; queue: { id: string; title: string; artist: string; by: string }[]; listeners: number; serverTime: number };
type Track = { id: string; title: string; artist: string; durationMs: number; plays: number; uploader: string; mine: boolean };
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

/** Royal Radio: everyone who taps "Listen live" hears the same song at the same moment. Members build the library and choose what plays next. */
export default function MusicRadio() {
  const [radio, setRadio] = useState<Radio | null>(null);
  const [skew, setSkew] = useState(0);
  const [listening, setListening] = useState(false);
  const [vol, setVol] = useState(0.9);
  const [tick, setTick] = useState(0);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [q, setQ] = useState("");
  const [isAdmin, setIsAdmin] = useState(false);
  const [msg, setMsg] = useState("");
  const [up, setUp] = useState<{ file: File | null; title: string; artist: string; ms: number; rights: boolean; busy: boolean }>({ file: null, title: "", artist: "", ms: 0, rights: false, busy: false });
  const audio = useRef<HTMLAudioElement>(null);
  const playing = useRef<string | null>(null);
  const skewRef = useRef(0);

  const poll = useCallback(async () => {
    try {
      const r = await api<Radio>(`/radio${listening ? "?listening=1" : ""}`);
      const s = r.serverTime - Date.now();
      skewRef.current = s;
      setSkew(s);
      setRadio(r);
    } catch {
      /* try again on the next tick */
    }
  }, [listening]);
  useEffect(() => {
    const t0 = setTimeout(() => void poll(), 0);
    const iv = setInterval(() => void poll(), 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(iv);
    };
  }, [poll]);
  useEffect(() => {
    const iv = setInterval(() => setTick(Date.now()), 500);
    return () => clearInterval(iv);
  }, []);

  const loadTracks = useCallback(async () => {
    try {
      setTracks((await api<{ tracks: Track[] }>(`/music?q=${encodeURIComponent(q.trim())}`)).tracks);
    } catch {
      /* ignore */
    }
  }, [q]);
  useEffect(() => {
    const t = setTimeout(() => void loadTracks(), 250);
    return () => clearTimeout(t);
  }, [loadTracks]);
  useEffect(() => {
    api<{ user: { isAdmin?: boolean } }>("/me")
      .then((r) => setIsAdmin(!!r.user.isAdmin))
      .catch(() => {});
  }, []);

  // Keep the speaker on the same song and the same moment as the radio.
  const now = radio?.now ?? null;
  useEffect(() => {
    const a = audio.current;
    if (!a) return;
    a.volume = vol;
    if (!listening || !now) {
      a.pause();
      playing.current = null;
      return;
    }
    const expected = (Date.now() + skewRef.current - now.startedAt) / 1000;
    if (playing.current !== now.id) {
      playing.current = now.id;
      a.src = `/api/music/${now.id}/stream`;
      const start = () => {
        a.currentTime = Math.max(0, expected);
        void a.play().catch(() => setMsg("Tap “Listen live” again to allow sound."));
      };
      a.addEventListener("loadedmetadata", start, { once: true });
      a.load();
    } else if (Math.abs(a.currentTime - expected) > 3 && !a.seeking && expected < a.duration) {
      a.currentTime = expected; // drifted (a slow connection paused it): jump back to the live moment
    }
  }, [now, listening, vol, tick]);

  const pos = now ? Math.min(now.durationMs, Math.max(0, tick + skew - now.startedAt)) : 0;

  async function run(fn: () => Promise<unknown>, ok = "") {
    setMsg("");
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }

  function pickFile(f: File | undefined) {
    if (!f) return;
    const a = new Audio(URL.createObjectURL(f));
    a.addEventListener("loadedmetadata", () => {
      setUp((u) => ({ ...u, file: f, ms: Math.round(a.duration * 1000), title: u.title || f.name.replace(/\.[a-z0-9]{2,4}$/i, "") }));
      URL.revokeObjectURL(a.src);
    });
    a.addEventListener("error", () => setMsg("That file can't be played. Use an MP3, M4A, AAC, OGG or WAV file."));
  }

  async function upload() {
    if (!up.file) return;
    setUp((u) => ({ ...u, busy: true }));
    setMsg("");
    try {
      const res = await fetch("/api/music", {
        method: "POST",
        headers: { "content-type": up.file.type || "audio/mpeg", "x-title": encodeURIComponent(up.title), "x-file": encodeURIComponent(up.file.name), "x-artist": encodeURIComponent(up.artist), "x-duration-ms": String(up.ms), "x-rights": up.rights ? "1" : "0" },
        body: up.file,
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new ApiError(d.error ?? "Upload failed.", res.status);
      setUp({ file: null, title: "", artist: "", ms: 0, rights: false, busy: false });
      setMsg("Added to the library. 🎶");
      void loadTracks();
    } catch (e) {
      setMsg((e as Error).message);
      setUp((u) => ({ ...u, busy: false }));
    }
  }

  return (
    <section className="page" style={{ padding: 16, overflowY: "auto", display: "grid", gap: 16, alignContent: "start" }} aria-label="Royal Radio">
      <header>
        <h2 style={{ margin: 0 }}>
          <Music2 size={22} style={{ verticalAlign: "-3px" }} /> Royal Radio
        </h2>
        <p className="text-muted" style={{ margin: "4px 0 0" }}>
          One live station for everyone. Tap Listen live to hear what&apos;s playing, pick songs from the library to play next, and add your own music.
        </p>
      </header>
      {msg && <p role="status">{msg}</p>}
      <audio ref={audio} preload="none" onEnded={() => void poll()} aria-hidden="true" />

      <div className="biz-card" style={{ gap: 10 }}>
        {now ? (
          <>
            <small className="text-muted">NOW PLAYING · {radio?.listeners ?? 0} listening</small>
            <strong style={{ fontSize: 20 }}>{now.title}</strong>
            <small className="text-muted">
              {now.artist ? `${now.artist} · ` : ""}added by {now.uploader}
            </small>
            <div className="gate-bar" aria-hidden="true">
              <i style={{ width: `${(pos / now.durationMs) * 100}%` }} />
            </div>
            <small className="text-muted">
              {mmss(pos)} / {mmss(now.durationMs)}
            </small>
          </>
        ) : (
          <p className="text-muted" style={{ margin: 0 }}>
            The radio is quiet. Add the first song below and it will start playing for everyone.
          </p>
        )}
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className={`btn ${listening ? "btn-secondary" : "btn-primary"}`} disabled={!now} onClick={() => setListening((l) => !l)} aria-pressed={listening}>
            {listening ? <Pause size={16} /> : <Play size={16} />} {listening ? "Stop listening" : "Listen live"}
          </button>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Volume2 size={16} aria-hidden="true" />
            <input type="range" min={0} max={1} step={0.05} value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label="Volume" />
          </label>
          {isAdmin && now && (
            <button type="button" className="btn btn-ghost" onClick={() => run(() => api("/radio/skip", { body: {} }).then(poll))}>
              <SkipForward size={16} /> Skip
            </button>
          )}
        </div>
        {radio && radio.queue.length > 0 && (
          <div>
            <small className="text-muted">UP NEXT</small>
            {radio.queue.map((s, i) => (
              <div key={s.id} style={{ fontSize: 14 }}>
                {i + 1}. {s.title}
                {s.artist ? ` · ${s.artist}` : ""} <span className="text-muted">(chosen by {s.by})</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="biz-card" style={{ gap: 8 }}>
        <strong>
          <Upload size={16} style={{ verticalAlign: "-3px" }} /> Add a song to the library
        </strong>
        <input type="file" accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/wav,audio/webm,.mp3,.m4a,.aac,.ogg,.wav" aria-label="Choose a song file" onChange={(e) => pickFile(e.target.files?.[0])} />
        {up.file && (
          <>
            <input className="input" aria-label="Song title" placeholder="Title" maxLength={100} value={up.title} onChange={(e) => setUp({ ...up, title: e.target.value })} />
            <input className="input" aria-label="Artist" placeholder="Artist (optional)" maxLength={100} value={up.artist} onChange={(e) => setUp({ ...up, artist: e.target.value })} />
            <small className="text-muted">
              {mmss(up.ms)} · {(up.file.size / 1048576).toFixed(1)} MB (up to 15 MB and 25 minutes)
            </small>
            <label className="check-row">
              <input type="checkbox" checked={up.rights} onChange={(e) => setUp({ ...up, rights: e.target.checked })} />
              <span>I made this music, or I have permission to share it here. I understand it will be played to everyone and that admins can remove it.</span>
            </label>
            <button type="button" className="btn btn-primary" disabled={up.busy || !up.rights || !up.title.trim() || up.ms < 5000} onClick={upload}>
              {up.busy ? "Uploading…" : "Add to library"}
            </button>
          </>
        )}
      </div>

      <div>
        <strong>Music library ({tracks.length})</strong>
        <input className="input" style={{ marginTop: 8 }} aria-label="Search the library" placeholder="Search songs or artists" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="admin-table" style={{ marginTop: 8 }}>
          {tracks.length === 0 && <p className="text-muted">No songs yet.</p>}
          {tracks.map((t) => (
            <div key={t.id} className="admin-user">
              <div style={{ minWidth: 0, flex: 1 }}>
                <strong>{t.title}</strong>
                <small className="text-muted" style={{ display: "block" }}>
                  {t.artist ? `${t.artist} · ` : ""}
                  {mmss(t.durationMs)} · by {t.uploader} · {t.plays} play{t.plays === 1 ? "" : "s"}
                </small>
              </div>
              <div className="admin-actions">
                <button type="button" className="btn btn-secondary" onClick={() => run(() => api("/radio/request", { body: { trackId: t.id } }).then(poll), `“${t.title}” will play next.`)}>
                  Play next
                </button>
                {(t.mine || isAdmin) && (
                  <button type="button" className="btn btn-ghost btn-icon" aria-label={`Remove ${t.title}`} onClick={() => window.confirm(`Remove "${t.title}" from the library?`) && void run(() => api(`/music/${t.id}`, { method: "DELETE" }).then(() => { void loadTracks(); void poll(); }), "Removed.")}>
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
