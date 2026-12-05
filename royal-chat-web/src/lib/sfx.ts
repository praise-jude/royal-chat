// Live sound effects, made from scratch with the browser's own audio engine. There are no sound files to download and nothing
// copyrighted: each effect is a few notes or a burst of noise that is generated the moment it plays.
// Sounds never start by themselves before the person has tapped something on the page (browsers don't allow it).

export type SfxCat = "welcome" | "celebrate" | "gift" | "interact";
export type SfxDef = { id: string; label: string; cat: SfxCat };
export const SFX: SfxDef[] = [
  { id: "welcome", label: "Welcome to my live", cat: "welcome" },
  { id: "audience", label: "Audience welcome", cat: "welcome" },
  { id: "viewer-join", label: "New viewer joined", cat: "welcome" },
  { id: "guest-join", label: "Guest joined", cat: "welcome" },
  { id: "applause", label: "Applause", cat: "celebrate" },
  { id: "cheer", label: "Crowd cheering", cat: "celebrate" },
  { id: "celebrate", label: "Celebration", cat: "celebrate" },
  { id: "victory", label: "Victory", cat: "celebrate" },
  { id: "fireworks", label: "Fireworks", cat: "celebrate" },
  { id: "party", label: "Party", cat: "celebrate" },
  { id: "gift-heart", label: "Heart gift", cat: "gift" },
  { id: "gift-rose", label: "Rose gift", cat: "gift" },
  { id: "gift-diamond", label: "Diamond gift", cat: "gift" },
  { id: "gift-crown", label: "Crown gift", cat: "gift" },
  { id: "gift-premium", label: "Premium gift", cat: "gift" },
  { id: "jackpot", label: "Jackpot", cat: "gift" },
  { id: "like", label: "Like", cat: "interact" },
  { id: "comment", label: "Comment", cat: "interact" },
  { id: "follower", label: "New follower", cat: "interact" },
  { id: "subscriber", label: "New subscriber", cat: "interact" },
  { id: "invite", label: "Host invitation", cat: "interact" },
  { id: "accepted", label: "Guest accepted", cat: "interact" },
];
export const CATS: { id: SfxCat; label: string }[] = [
  { id: "welcome", label: "Welcome" },
  { id: "celebrate", label: "Celebration" },
  { id: "gift", label: "Gifts" },
  { id: "interact", label: "Interaction" },
];

export type SfxPrefs = { master: number; welcome: number; celebrate: number; gift: number; interact: number };
export const DEFAULT_SFX: SfxPrefs = { master: 0.8, welcome: 0.8, celebrate: 0.8, gift: 0.8, interact: 0.5 };
export const loadSfxPrefs = (): SfxPrefs => {
  try {
    return { ...DEFAULT_SFX, ...(JSON.parse(localStorage.getItem("rc-sfx") ?? "{}") as Partial<SfxPrefs>) };
  } catch {
    return DEFAULT_SFX;
  }
};
export const saveSfxPrefs = (p: SfxPrefs) => localStorage.setItem("rc-sfx", JSON.stringify(p));

let ctx: AudioContext | null = null;
let busy = 0; // one effect at a time: a new one cuts in only after the last has mostly finished
let enabled = true;
export const setSfxEnabled = (on: boolean) => (enabled = on);

type G = { c: AudioContext; out: GainNode; t: number };
const tone = (g: G, freq: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.5, slideTo?: number) => {
  const o = g.c.createOscillator();
  const a = g.c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, g.t + at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, g.t + at + dur);
  a.gain.setValueAtTime(0.0001, g.t + at);
  a.gain.exponentialRampToValueAtTime(vol, g.t + at + 0.02);
  a.gain.exponentialRampToValueAtTime(0.0001, g.t + at + dur);
  o.connect(a).connect(g.out);
  o.start(g.t + at);
  o.stop(g.t + at + dur + 0.05);
};
const noise = (g: G, at: number, dur: number, vol = 0.4, hp = 800, lp = 6000) => {
  const n = Math.floor(g.c.sampleRate * dur);
  const buf = g.c.createBuffer(1, n, g.c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const s = g.c.createBufferSource();
  s.buffer = buf;
  const f1 = g.c.createBiquadFilter();
  f1.type = "highpass";
  f1.frequency.value = hp;
  const f2 = g.c.createBiquadFilter();
  f2.type = "lowpass";
  f2.frequency.value = lp;
  const a = g.c.createGain();
  a.gain.setValueAtTime(0.0001, g.t + at);
  a.gain.exponentialRampToValueAtTime(vol, g.t + at + Math.min(0.05, dur / 3));
  a.gain.exponentialRampToValueAtTime(0.0001, g.t + at + dur);
  s.connect(f1).connect(f2).connect(a).connect(g.out);
  s.start(g.t + at);
};
const arp = (g: G, notes: number[], gap: number, dur: number, type: OscillatorType = "sine", vol = 0.4, at = 0) => notes.forEach((f, i) => tone(g, f, at + i * gap, dur, type, vol));
const N = { C5: 523, D5: 587, E5: 659, G5: 784, A5: 880, C6: 1047, E6: 1319, G6: 1568, G4: 392, C4: 262, E4: 330 };

const RECIPES: Record<string, (g: G) => number> = {
  welcome: (g) => (arp(g, [N.C5, N.E5, N.G5, N.C6], 0.12, 0.5, "triangle", 0.4), 0.9),
  audience: (g) => (noise(g, 0, 1.2, 0.18, 1200, 5000), arp(g, [N.G5, N.C6], 0.18, 0.4, "triangle", 0.25, 0.1), 1.3),
  "viewer-join": (g) => (tone(g, N.E5, 0, 0.18, "sine", 0.25), tone(g, N.A5, 0.1, 0.2, "sine", 0.2), 0.4),
  "guest-join": (g) => (arp(g, [N.G5, N.C6, N.E6], 0.09, 0.25, "triangle", 0.3), 0.6),
  applause: (g) => {
    for (let i = 0; i < 14; i++) noise(g, i * 0.1 + Math.random() * 0.05, 0.12, 0.28, 1500, 7000);
    noise(g, 0.2, 1.5, 0.18, 900, 4500);
    return 1.8;
  },
  cheer: (g) => (noise(g, 0, 1.6, 0.25, 500, 3500), tone(g, 330, 0, 1.4, "sawtooth", 0.06, 520), tone(g, 440, 0.1, 1.3, "sawtooth", 0.05, 700), 1.8),
  celebrate: (g) => (arp(g, [N.C5, N.E5, N.G5, N.C6, N.E6, N.G6], 0.09, 0.4, "triangle", 0.4), noise(g, 0.5, 0.7, 0.15, 3000, 8000), 1.3),
  victory: (g) => (arp(g, [N.C5, N.C5, N.C5, N.G5, N.E5, N.G5, N.C6], 0.16, 0.35, "square", 0.22), tone(g, N.C6, 1.15, 0.9, "triangle", 0.35), 2.1),
  fireworks: (g) => {
    for (let i = 0; i < 5; i++) {
      const at = i * 0.38;
      tone(g, 1400, at, 0.35, "sine", 0.2, 220);
      noise(g, at + 0.32, 0.45, 0.5, 200, 3500);
    }
    return 2.2;
  },
  party: (g) => {
    for (let i = 0; i < 8; i++) tone(g, i % 2 ? N.G5 : N.C5, i * 0.2, 0.18, "square", 0.18);
    noise(g, 0, 1.6, 0.08, 4000, 9000);
    return 1.8;
  },
  "gift-heart": (g) => (arp(g, [N.E5, N.A5, N.C6], 0.08, 0.3, "sine", 0.35), 0.6),
  "gift-rose": (g) => (arp(g, [N.G5, N.C6, N.E6], 0.1, 0.35, "triangle", 0.35), 0.7),
  "gift-diamond": (g) => (arp(g, [N.C6, N.E6, N.G6, N.C6 * 2], 0.07, 0.5, "sine", 0.3), tone(g, 4200, 0.3, 0.6, "sine", 0.1), 1.1),
  "gift-crown": (g) => (arp(g, [N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6], 0.11, 0.45, "triangle", 0.38), 1.4),
  "gift-premium": (g) => (arp(g, [N.C5, N.G5, N.C6, N.E6, N.G6], 0.1, 0.55, "triangle", 0.4), noise(g, 0.4, 0.8, 0.1, 5000, 9000), 1.4),
  jackpot: (g) => {
    for (let i = 0; i < 12; i++) tone(g, N.C6 + (i % 4) * 170, i * 0.07, 0.15, "square", 0.17);
    arp(g, [N.C5, N.E5, N.G5, N.C6], 0.18, 0.7, "triangle", 0.4, 0.9);
    noise(g, 0.9, 1.2, 0.2, 2500, 9000);
    return 2.4;
  },
  like: (g) => (tone(g, 880, 0, 0.1, "sine", 0.22), 0.2),
  comment: (g) => (tone(g, 660, 0, 0.08, "sine", 0.2), tone(g, 880, 0.07, 0.1, "sine", 0.18), 0.3),
  follower: (g) => (arp(g, [N.E5, N.G5, N.C6], 0.1, 0.25, "sine", 0.3), 0.5),
  subscriber: (g) => (arp(g, [N.C5, N.E5, N.G5, N.C6, N.E6], 0.09, 0.3, "triangle", 0.32), 0.7),
  invite: (g) => (tone(g, N.G5, 0, 0.25, "triangle", 0.3), tone(g, N.G5, 0.3, 0.25, "triangle", 0.3), 0.7),
  accepted: (g) => (arp(g, [N.E5, N.C6], 0.12, 0.3, "triangle", 0.3), 0.5),
};

/** Play one effect at a volume (0..1, already multiplied by the person's category and master volume). Returns false when it was skipped. */
export function playSfx(id: string, volume: number): boolean {
  if (!enabled || volume <= 0 || !RECIPES[id]) return false;
  if (Date.now() < busy) return false; // don't let sounds pile up on top of each other
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
      if ((ctx.state as AudioContextState) !== "running") return false; // the browser hasn't allowed sound yet
    }
    const out = ctx.createGain();
    out.gain.value = Math.min(1, volume) * 0.9;
    out.connect(ctx.destination);
    const len = RECIPES[id]({ c: ctx, out, t: ctx.currentTime + 0.02 });
    busy = Date.now() + Math.min(1500, len * 600);
    setTimeout(() => out.disconnect(), len * 1000 + 300);
    return true;
  } catch {
    return false;
  }
}
/** Plays a sound an admin uploaded (a normal audio file) at a volume. Returns false when the browser doesn't allow sound yet. */
let assetEl: HTMLAudioElement | null = null;
export function playAssetSound(assetId: string, volume: number): boolean {
  if (!enabled || volume <= 0 || Date.now() < busy) return false;
  try {
    assetEl?.pause();
    assetEl = new Audio(`/api/live-assets/${assetId}/file`);
    assetEl.volume = Math.min(1, volume);
    busy = Date.now() + 1200;
    assetEl.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}
/** A short two-note beep through the chosen speaker, to check that you can hear anything at all. Returns false if the browser blocked it. */
export async function testBeep(sink?: string): Promise<boolean> {
  const n = 12000;
  const wav = new Uint8Array(44 + n * 2);
  const dv = new DataView(wav.buffer);
  const txt = (o: number, t: string) => [...t].forEach((c, k) => dv.setUint8(o + k, c.charCodeAt(0)));
  txt(0, "RIFF");
  dv.setUint32(4, 36 + n * 2, true);
  txt(8, "WAVEfmt ");
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true);
  dv.setUint32(24, 22050, true);
  dv.setUint32(28, 44100, true);
  dv.setUint16(32, 2, true);
  dv.setUint16(34, 16, true);
  txt(36, "data");
  dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.round(Math.sin((2 * Math.PI * (i < n / 2 ? 660 : 880) * i) / 22050) * 12000 * Math.min(1, (n - i) / 2000)), true);
  const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
  const a = new Audio(url) as HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> };
  if (sink) await a.setSinkId?.(sink).catch(() => {});
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return a.play().then(() => true, () => false);
}
export const savedSpeaker = () => (typeof localStorage === "undefined" ? "" : (localStorage.getItem("rc-speaker") ?? ""));
export const isAssetId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export const sfxCat = (id: string): SfxCat => SFX.find((s) => s.id === id)?.cat ?? "interact";
export const giftSfx = (giftId: string) => (giftId === "heart" ? "gift-heart" : giftId === "rose" ? "gift-rose" : giftId === "diamond" ? "gift-diamond" : giftId === "crown" ? "gift-crown" : "gift-premium");
