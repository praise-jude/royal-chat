"use client";

import { useMemo, useRef, type ReactNode } from "react";
import { ChevronDown, Circle, Maximize2, Mic, MicOff, Minimize2, MonitorUp, PhoneOff, Settings, Sparkles, SwitchCamera, UserPlus, Video, VideoOff, X } from "lucide-react";
import { presetBackgrounds, type Fx } from "@/lib/videoFx";

export type Quality = "auto" | "hd" | "saver";
export type CallPrefs = { fx: Fx; presetId: string | null; quality: Quality; mirror: boolean };
export type Devices = { cams: { id: string; label: string }[]; mics: { id: string; label: string }[]; speakers?: { id: string; label: string }[]; camId: string; micId: string; speakerId?: string };

function Btn({ label, icon, on, off, bad, disabled, onClick }: { label: string; icon: ReactNode; on?: boolean; off?: boolean; bad?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`meet-btn ${on ? "on" : ""} ${off ? "off" : ""} ${bad ? "bad" : ""}`} aria-label={label} aria-pressed={on} disabled={disabled} onClick={onClick}>
      <span className="meet-ico">{icon}</span>
      <small>{label}</small>
    </button>
  );
}

/** Meet / Zoom style bottom bar: mute, camera, share, effects, flip, settings, end. */
export function CallToolbar(p: {
  video: boolean;
  muted: boolean;
  camOff: boolean;
  sharing: boolean;
  panel: "effects" | "settings" | null;
  fullscreen: boolean;
  canFlip: boolean;
  canShare: boolean;
  onMute: () => void;
  onCam: () => void;
  onShare: () => void;
  onFlip: () => void;
  onPanel: (v: "effects" | "settings" | null) => void;
  onFullscreen: () => void;
  onEnd: () => void;
  rec?: "off" | "asking" | "mine" | "theirs";
  onRecord?: () => void;
  onPip?: () => void;
  onMinimize?: () => void;
  onAdd?: () => void;
}) {
  return (
    <div className="meet-bar" role="toolbar" aria-label="Call controls">
      <Btn label={p.muted ? "Unmute" : "Mute"} icon={p.muted ? <MicOff size={22} /> : <Mic size={22} />} off={p.muted} onClick={p.onMute} />
      {p.video && <Btn label={p.camOff ? "Start video" : "Stop video"} icon={p.camOff ? <VideoOff size={22} /> : <Video size={22} />} off={p.camOff} onClick={p.onCam} />}
      {p.video && p.canShare && <Btn label={p.sharing ? "Stop share" : "Share screen"} icon={<MonitorUp size={22} />} on={p.sharing} onClick={p.onShare} />}
      {p.video && <Btn label="Effects" icon={<Sparkles size={22} />} on={p.panel === "effects"} onClick={() => p.onPanel(p.panel === "effects" ? null : "effects")} />}
      {p.video && p.canFlip && <Btn label="Flip" icon={<SwitchCamera size={22} />} onClick={p.onFlip} />}
      <Btn label="Settings" icon={<Settings size={22} />} on={p.panel === "settings"} onClick={() => p.onPanel(p.panel === "settings" ? null : "settings")} />
      {p.onRecord && <Btn label={p.rec === "mine" ? "Stop rec" : p.rec === "theirs" ? "Stop their rec" : p.rec === "asking" ? "Asking…" : "Record"} icon={<Circle size={22} fill={p.rec && p.rec !== "off" ? "#ff3b4e" : "none"} color={p.rec && p.rec !== "off" ? "#ff3b4e" : "currentColor"} />} on={!!p.rec && p.rec !== "off"} onClick={p.onRecord} />}
      {p.onPip && <Btn label="Pop out" icon={<Minimize2 size={22} />} onClick={p.onPip} />}
      {p.onAdd && <Btn label="Add people" icon={<UserPlus size={22} />} onClick={p.onAdd} />}
      {p.onMinimize && <Btn label="Minimize" icon={<ChevronDown size={22} />} onClick={p.onMinimize} />}
      <Btn label={p.fullscreen ? "Exit full" : "Full screen"} icon={p.fullscreen ? <Minimize2 size={22} /> : <Maximize2 size={22} />} onClick={p.onFullscreen} />
      <Btn label="End" icon={<PhoneOff size={22} />} bad onClick={p.onEnd} />
    </div>
  );
}

const QUALITY: [Quality, string, string][] = [
  ["auto", "Auto", "Adjusts to your connection"],
  ["hd", "HD", "Sharpest picture, uses more data"],
  ["saver", "Data saver", "Smaller picture, smooth on weak signal"],
];

/** The pop-up above the toolbar: backgrounds and picture effects, or video, audio and quality settings. */
export function CallPanel(p: {
  kind: "effects" | "settings";
  prefs: CallPrefs;
  devices: Devices;
  video: boolean;
  onFx: (f: Partial<Fx>, presetId?: string | null) => void;
  onQuality: (q: Quality) => void;
  onMirror: (m: boolean) => void;
  onCamera: (id: string) => void;
  onMic: (id: string) => void;
  onSpeaker?: (id: string) => void;
  onTest?: () => void;
  onClose: () => void;
  onCustomBg: (file: File) => void;
}) {
  const presets = useMemo(() => (p.kind === "effects" ? presetBackgrounds() : []), [p.kind]);
  const file = useRef<HTMLInputElement>(null);
  const { fx } = p.prefs;
  return (
    <div className="meet-panel" role="dialog" aria-label={p.kind === "effects" ? "Backgrounds and effects" : "Call settings"}>
      <div className="meet-panel-head">
        <strong>{p.kind === "effects" ? "Backgrounds & effects" : "Settings"}</strong>
        <button type="button" className="btn btn-ghost btn-icon" aria-label="Close" onClick={p.onClose}>
          <X size={18} />
        </button>
      </div>
      {p.kind === "effects" ? (
        <>
          <small className="text-muted">Background</small>
          <div className="meet-bgs">
            <button type="button" className={`meet-bg ${fx.bg === "none" ? "sel" : ""}`} onClick={() => p.onFx({ bg: "none" }, null)} aria-pressed={fx.bg === "none"}>
              None
            </button>
            <button type="button" className={`meet-bg ${fx.bg === "blur" ? "sel" : ""}`} onClick={() => p.onFx({ bg: "blur" }, null)} aria-pressed={fx.bg === "blur"}>
              Blur
            </button>
            <button type="button" className={`meet-bg ${fx.bg === "blur-strong" ? "sel" : ""}`} onClick={() => p.onFx({ bg: "blur-strong" }, null)} aria-pressed={fx.bg === "blur-strong"}>
              Strong blur
            </button>
            {presets.map((b) => (
              <button key={b.id} type="button" className={`meet-bg ${fx.bg === "image" && fx.image === b.url ? "sel" : ""}`} style={{ backgroundImage: `url(${b.url})` }} aria-label={`Background: ${b.name}`} onClick={() => p.onFx({ bg: "image", image: b.url }, b.id)}>
                <span>{b.name}</span>
              </button>
            ))}
            <button type="button" className="meet-bg" onClick={() => file.current?.click()}>
              + Your picture
            </button>
            <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) p.onCustomBg(f); }} />
          </div>
          <small className="text-muted">The first time you pick a background, a small model downloads (about 250 KB plus the engine). Your video never leaves your device for this.</small>
          <label className="check-row">
            <input type="checkbox" checked={fx.touchUp} onChange={(e) => p.onFx({ touchUp: e.target.checked })} /> Touch up my appearance (softer skin, brighter look)
          </label>
          <label className="check-row">
            <input type="checkbox" checked={fx.light} onChange={(e) => p.onFx({ light: e.target.checked })} /> Low-light boost (brightens a dark room)
          </label>
        </>
      ) : (
        <>
          {p.video && (
            <>
              <small className="text-muted">Video quality</small>
              <div className="meet-seg" role="group" aria-label="Video quality">
                {QUALITY.map(([k, name, hint]) => (
                  <button key={k} type="button" aria-pressed={p.prefs.quality === k} title={hint} onClick={() => p.onQuality(k)}>
                    {name}
                  </button>
                ))}
              </div>
              <small className="text-muted">{QUALITY.find((q) => q[0] === p.prefs.quality)?.[2]}</small>
              <label className="check-row">
                <input type="checkbox" checked={p.prefs.mirror} onChange={(e) => p.onMirror(e.target.checked)} /> Mirror my video
              </label>
              {p.devices.cams.length > 1 && (
                <label>
                  <small className="text-muted">Camera</small>
                  <select className="input" value={p.devices.camId} onChange={(e) => p.onCamera(e.target.value)} aria-label="Camera">
                    {p.devices.cams.map((c, i) => (
                      <option key={c.id} value={c.id}>
                        {c.label || `Camera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
          {p.devices.mics.length > 1 && (
            <label>
              <small className="text-muted">Microphone</small>
              <select className="input" value={p.devices.micId} onChange={(e) => p.onMic(e.target.value)} aria-label="Microphone">
                {p.devices.mics.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {c.label || `Microphone ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {(p.devices.speakers?.length ?? 0) > 0 && p.onSpeaker && (
            <label>
              <small className="text-muted">Speaker (where you hear the other person)</small>
              <select className="input" value={p.devices.speakerId ?? ""} onChange={(e) => p.onSpeaker?.(e.target.value)} aria-label="Speaker">
                {p.devices.speakers!.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {c.label || `Speaker ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>
          )}
          {p.onTest && (
            <button type="button" className="btn btn-secondary" onClick={p.onTest}>
              🔊 Test my speaker
            </button>
          )}
          <small className="text-muted">Echo cancellation and noise reduction are always on.</small>
        </>
      )}
    </div>
  );
}

/** Three signal bars showing how good the connection is. */
export function QualityBars({ level }: { level: "good" | "fair" | "poor" | null }) {
  if (!level) return null;
  const n = level === "good" ? 3 : level === "fair" ? 2 : 1;
  return (
    <span className={`meet-q ${level}`} role="img" aria-label={`Connection ${level}`} title={`Connection: ${level}`}>
      {[1, 2, 3].map((i) => (
        <i key={i} className={i <= n ? "on" : ""} style={{ height: 5 + i * 4 }} />
      ))}
    </span>
  );
}
