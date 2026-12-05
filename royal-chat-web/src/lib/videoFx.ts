// Video effects for calls, all done on the person's own device: background blur or picture, "touch up" and low-light boost.
// The segmentation model (about 250 KB) and its engine are downloaded once from Google's public CDN; no video leaves the device.
export type Tune = { bright: number; contrast: number; sat: number; warm: number }; // percent (warmth: -50 cool .. +50 warm)
export const NO_TUNE: Tune = { bright: 100, contrast: 100, sat: 100, warm: 0 };
export type Fx = { bg: "none" | "blur" | "blur-strong" | "image"; image: string | null; touchUp: boolean; light: boolean; tune?: Tune };
export const hasTune = (f: Fx) => !!f.tune && (f.tune.bright !== 100 || f.tune.contrast !== 100 || f.tune.sat !== 100 || f.tune.warm !== 0);
export const NO_FX: Fx = { bg: "none", image: null, touchUp: false, light: false };
export const fxActive = (f: Fx) => f.bg !== "none" || f.touchUp || f.light || hasTune(f);

const VER = "1.3.0";
const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

type Segmenter = { segmentForVideo: (v: HTMLVideoElement, ts: number) => { confidenceMasks?: { getAsFloat32Array: () => Float32Array; width: number; height: number; close: () => void }[]; close: () => void } };
let segPromise: Promise<Segmenter> | null = null;
function loadSegmenter(): Promise<Segmenter> {
  segPromise ??= (async () => {
    const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
    const vision = await FilesetResolver.forVisionTasks(`https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VER}/wasm`);
    const make = (delegate: "GPU" | "CPU") => ImageSegmenter.createFromOptions(vision, { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", outputConfidenceMasks: true, outputCategoryMask: false });
    try {
      return (await make("GPU")) as unknown as Segmenter;
    } catch {
      return (await make("CPU")) as unknown as Segmenter;
    }
  })();
  segPromise.catch(() => (segPromise = null));
  return segPromise;
}

/** Draws the camera (with the chosen effects) onto a canvas and exposes the result as a video track. */
export class FxPipeline {
  readonly track: MediaStreamTrack;
  private video = document.createElement("video");
  private out = document.createElement("canvas");
  private tmp = document.createElement("canvas");
  private timer: ReturnType<typeof setInterval>;
  private seg: Segmenter | null = null;
  private bgImg: HTMLImageElement | null = null;
  private bgSrc: string | null = null;
  private stopped = false;
  private busy = false;
  private maxW = 800;

  constructor(
    source: MediaStreamTrack,
    private get: () => Fx,
  ) {
    this.video.srcObject = new MediaStream([source]);
    this.video.muted = true;
    this.video.playsInline = true;
    void this.video.play().catch(() => {});
    this.out.width = 640;
    this.out.height = 360;
    this.track = this.out.captureStream(30).getVideoTracks()[0];
    this.track.contentHint = "motion";
    this.timer = setInterval(() => this.tick(), 1000 / 30);
  }

  setQualityWidth(w: number) {
    this.maxW = w;
  }

  private filterString(f: Fx) {
    if (!f.touchUp && !f.light && !hasTune(f)) return "none";
    const t = f.tune ?? NO_TUNE;
    const base = f.touchUp || f.light ? { b: f.light ? 1.28 : 1.03, c: f.light ? 1.08 : 1.04, s: 1.08 } : { b: 1, c: 1, s: 1 };
    const warm = t.warm > 0 ? ` sepia(${(t.warm / 100).toFixed(2)})` : t.warm < 0 ? ` hue-rotate(${Math.round(-t.warm * 0.5)}deg)` : "";
    return `brightness(${(base.b * t.bright / 100).toFixed(2)}) contrast(${(base.c * t.contrast / 100).toFixed(2)}) saturate(${(base.s * t.sat / 100).toFixed(2)})${warm}${f.touchUp ? " blur(0.7px)" : ""}`;
  }

  private tick() {
    if (this.stopped || this.busy) return;
    const v = this.video;
    if (!v.videoWidth) return;
    this.busy = true;
    try {
      const f = this.get();
      const sc = Math.min(1, this.maxW / v.videoWidth);
      const w = Math.round(v.videoWidth * sc);
      const h = Math.round(v.videoHeight * sc);
      if (this.out.width !== w || this.out.height !== h) {
        this.out.width = w;
        this.out.height = h;
        this.tmp.width = w;
        this.tmp.height = h;
      }
      const ctx = this.out.getContext("2d")!;
      const filt = this.filterString(f);
      if (f.bg === "none") {
        ctx.filter = filt;
        ctx.drawImage(v, 0, 0, w, h);
        ctx.filter = "none";
        return;
      }
      if (!this.seg) {
        void loadSegmenter().then((s) => (this.seg = s)).catch(() => {});
        ctx.filter = filt;
        ctx.drawImage(v, 0, 0, w, h);
        ctx.filter = "none";
        return;
      }
      const res = this.seg.segmentForVideo(v, performance.now());
      const mask = res.confidenceMasks?.[0];
      if (!mask) {
        res.close();
        ctx.drawImage(v, 0, 0, w, h);
        return;
      }
      const m = mask.getAsFloat32Array();
      const mw = mask.width;
      const mh = mask.height;
      // Background layer
      if (f.bg === "image" && f.image) {
        if (this.bgSrc !== f.image) {
          this.bgSrc = f.image;
          this.bgImg = new Image();
          this.bgImg.src = f.image;
        }
        if (this.bgImg?.complete && this.bgImg.naturalWidth) {
          const s2 = Math.max(w / this.bgImg.naturalWidth, h / this.bgImg.naturalHeight);
          const dw = this.bgImg.naturalWidth * s2;
          const dh = this.bgImg.naturalHeight * s2;
          ctx.drawImage(this.bgImg, (w - dw) / 2, (h - dh) / 2, dw, dh);
        } else {
          ctx.fillStyle = "#101840";
          ctx.fillRect(0, 0, w, h);
        }
      } else {
        const px = f.bg === "blur-strong" ? 22 : 10;
        ctx.filter = `blur(${px}px)`;
        ctx.drawImage(v, -px, -px, w + px * 2, h + px * 2);
        ctx.filter = "none";
      }
      // Which way does this model's mask point? A person sits near the middle, so the middle should be "person".
      let mid = 0;
      let edge = 0;
      let nm = 0;
      let ne = 0;
      for (let y = 0; y < mh; y += 8)
        for (let x = 0; x < mw; x += 8) {
          const val = m[y * mw + x];
          if (x > mw * 0.3 && x < mw * 0.7 && y > mh * 0.3 && y < mh * 0.8) {
            mid += val;
            nm++;
          } else if (x < mw * 0.12 || x > mw * 0.88) {
            edge += val;
            ne++;
          }
        }
      const invert = nm && ne ? mid / nm < edge / ne : false;
      // Person layer: the camera picture with the mask as its see-through channel
      const t = this.tmp.getContext("2d", { willReadFrequently: true })!;
      t.filter = filt;
      t.drawImage(v, 0, 0, w, h);
      t.filter = "none";
      const img = t.getImageData(0, 0, w, h);
      const d = img.data;
      for (let y = 0; y < h; y++) {
        const my = Math.min(mh - 1, Math.floor((y / h) * mh)) * mw;
        for (let x = 0; x < w; x++) {
          let p = m[my + Math.min(mw - 1, Math.floor((x / w) * mw))];
          if (invert) p = 1 - p;
          const a = (p - 0.3) / 0.35;
          d[(y * w + x) * 4 + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
        }
      }
      t.putImageData(img, 0, 0);
      ctx.drawImage(this.tmp, 0, 0);
      mask.close();
      res.close();
    } catch {
      /* skip this frame */
    } finally {
      this.busy = false;
    }
  }

  stop() {
    this.stopped = true;
    clearInterval(this.timer);
    this.track.stop();
    this.video.srcObject = null;
  }
}

/** Ready-made backgrounds drawn on the fly (no image files to download). */
export function presetBackgrounds(): { id: string; name: string; url: string }[] {
  const make = (id: string, name: string, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
    const c = document.createElement("canvas");
    c.width = 960;
    c.height = 540;
    draw(c.getContext("2d")!, 960, 540);
    return { id, name, url: c.toDataURL("image/jpeg", 0.85) };
  };
  const grad = (stops: [number, string][], angle = 0.6) => (c: CanvasRenderingContext2D, w: number, h: number) => {
    const g = c.createLinearGradient(0, 0, w * angle, h);
    stops.forEach(([o, col]) => g.addColorStop(o, col));
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  };
  const glow = (c: CanvasRenderingContext2D, x: number, y: number, r: number, col: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 960, 540);
  };
  const stars = (c: CanvasRenderingContext2D, w: number, h: number, n: number, seed: number) => {
    for (let i = 0; i < n; i++) {
      const x = ((i * 7919 + seed * 131) % 1000) / 1000 * w;
      const y = ((i * 104729 + seed * 977) % 1000) / 1000 * h * 0.85;
      c.fillStyle = `rgba(255,255,255,${0.35 + ((i * 31) % 65) / 100})`;
      c.fillRect(x, y, 1 + (i % 3 === 0 ? 1 : 0), 1 + (i % 3 === 0 ? 1 : 0));
    }
  };
  const ridge = (c: CanvasRenderingContext2D, w: number, h: number, col: string, base: number, waves: number) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) c.lineTo(x, h * base - Math.abs(Math.sin(x / w * waves * Math.PI + base * 5)) * h * 0.16 - Math.sin(x / 61) * 6);
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  };
  const towers = (c: CanvasRenderingContext2D, w: number, h: number, col: string, n: number, seed: number, lit: string) => {
    for (let i = 0; i < n; i++) {
      const bw = w / n;
      const bh = h * (0.28 + ((i * 53 + seed * 29) % 40) / 100);
      c.fillStyle = col;
      c.fillRect(i * bw, h - bh, bw - 4, bh);
      c.fillStyle = lit;
      for (let y = h - bh + 12; y < h - 10; y += 22) for (let x = i * bw + 8; x < i * bw + bw - 14; x += 18) if (((x * 7 + y * 13) % 5) < 2) c.fillRect(x, y, 6, 9);
    }
  };
  return [
    make("royal", "Royal night", (c, w, h) => {
      grad([[0, "#0b1030"], [1, "#3b2a8c"]])(c, w, h);
      glow(c, 200, 120, 320, "rgba(140,120,255,.55)");
      glow(c, 780, 420, 300, "rgba(80,160,255,.4)");
    }),
    make("sunset", "Sunset", (c, w, h) => {
      grad([[0, "#ff9966"], [0.5, "#ff5e62"], [1, "#4b1d6b"]], 0.2)(c, w, h);
      glow(c, 480, 380, 260, "rgba(255,230,150,.7)");
    }),
    make("ocean", "Ocean", (c, w, h) => {
      grad([[0, "#a8e6ff"], [0.55, "#2b8cc4"], [1, "#0a2a5e"]], 0.1)(c, w, h);
      glow(c, 760, 90, 200, "rgba(255,255,255,.55)");
    }),
    make("forest", "Forest", (c, w, h) => {
      grad([[0, "#d7f5c2"], [0.5, "#4caf6a"], [1, "#0d3b2a"]], 0.3)(c, w, h);
      glow(c, 200, 80, 240, "rgba(255,255,200,.5)");
    }),
    make("office", "Bright office", (c, w, h) => {
      grad([[0, "#f4f6fb"], [1, "#d5dbea"]], 0.2)(c, w, h);
      c.fillStyle = "rgba(120,140,190,.25)";
      c.fillRect(0, h * 0.72, w, h * 0.28);
      c.fillStyle = "rgba(255,255,255,.7)";
      c.fillRect(w * 0.1, h * 0.12, w * 0.18, h * 0.4);
      c.fillRect(w * 0.72, h * 0.18, w * 0.16, h * 0.34);
    }),
    make("gold", "Gold", (c, w, h) => {
      grad([[0, "#fff1b8"], [0.5, "#e0a82e"], [1, "#6b4510"]], 0.4)(c, w, h);
      glow(c, 500, 200, 300, "rgba(255,255,255,.4)");
    }),
    make("aurora", "Aurora", (c, w, h) => {
      grad([[0, "#020617"], [1, "#0b2a4a"]], 0.1)(c, w, h);
      stars(c, w, h, 90, 7);
      glow(c, 260, 200, 330, "rgba(60,255,170,.5)");
      glow(c, 620, 150, 300, "rgba(120,90,255,.5)");
      glow(c, 860, 260, 220, "rgba(60,220,255,.4)");
      ridge(c, w, h, "#04101c", 0.82, 3);
    }),
    make("neon", "Neon city", (c, w, h) => {
      grad([[0, "#12002b"], [0.6, "#4a0e6b"], [1, "#ff4fa3"]], 0.1)(c, w, h);
      glow(c, 480, 400, 330, "rgba(255,120,200,.5)");
      towers(c, w, h, "#0a0518", 11, 5, "rgba(255,230,120,.8)");
    }),
    make("galaxy", "Galaxy", (c, w, h) => {
      grad([[0, "#05030f"], [1, "#1a0b3d"]], 0.5)(c, w, h);
      glow(c, 300, 260, 380, "rgba(150,80,255,.5)");
      glow(c, 680, 200, 300, "rgba(60,140,255,.4)");
      glow(c, 520, 300, 160, "rgba(255,180,230,.3)");
      stars(c, w, h, 220, 3);
    }),
    make("rose", "Rose gold", (c, w, h) => {
      grad([[0, "#ffe3e3"], [0.5, "#f4a6a6"], [1, "#b76e79"]], 0.35)(c, w, h);
      glow(c, 700, 120, 260, "rgba(255,255,255,.6)");
      glow(c, 150, 440, 240, "rgba(255,210,180,.5)");
    }),
    make("tropical", "Tropical", (c, w, h) => {
      grad([[0, "#9bf1ff"], [0.5, "#35c4b0"], [1, "#0b6e5a"]], 0.15)(c, w, h);
      glow(c, 780, 110, 190, "rgba(255,245,170,.85)");
      c.fillStyle = "rgba(250,230,160,.9)";
      c.fillRect(0, h * 0.82, w, h * 0.18);
      ridge(c, w, h, "rgba(10,90,70,.7)", 0.7, 2);
    }),
    make("blossom", "Cherry blossom", (c, w, h) => {
      grad([[0, "#fff0f5"], [1, "#f7b6cf"]], 0.2)(c, w, h);
      for (let i = 0; i < 70; i++) {
        c.fillStyle = `rgba(255,${150 + ((i * 37) % 70)},${190 + ((i * 53) % 50)},${0.35 + ((i * 17) % 50) / 100})`;
        c.beginPath();
        c.arc(((i * 211) % 960), ((i * 97) % 540), 6 + ((i * 13) % 14), 0, Math.PI * 2);
        c.fill();
      }
      glow(c, 480, 100, 300, "rgba(255,255,255,.55)");
    }),
    make("studio", "Dark studio", (c, w, h) => {
      grad([[0, "#1b1d28"], [1, "#07080d"]], 0.2)(c, w, h);
      glow(c, 480, 60, 420, "rgba(150,170,255,.35)");
      c.fillStyle = "rgba(255,255,255,.04)";
      c.fillRect(0, h * 0.78, w, h * 0.22);
    }),
    make("mountain", "Mountain dawn", (c, w, h) => {
      grad([[0, "#ffd9a0"], [0.45, "#ff9a8b"], [1, "#4b3a7a"]], 0.1)(c, w, h);
      glow(c, 480, 330, 240, "rgba(255,240,190,.8)");
      ridge(c, w, h, "rgba(90,70,140,.75)", 0.62, 4);
      ridge(c, w, h, "rgba(40,30,80,.95)", 0.8, 6);
    }),
    make("candy", "Candy", (c, w, h) => {
      grad([[0, "#ffd1ff"], [0.5, "#a6c1ff"], [1, "#7de3ff"]], 0.5)(c, w, h);
      glow(c, 200, 120, 260, "rgba(255,255,255,.6)");
      glow(c, 800, 440, 260, "rgba(255,150,230,.5)");
    }),
    make("luxury", "Luxury room", (c, w, h) => {
      grad([[0, "#2b1a0a"], [0.6, "#6b4a1e"], [1, "#150b04"]], 0.2)(c, w, h);
      glow(c, 480, 120, 380, "rgba(255,214,130,.55)");
      glow(c, 150, 200, 160, "rgba(255,230,170,.45)");
      glow(c, 810, 200, 160, "rgba(255,230,170,.45)");
      c.fillStyle = "rgba(255,215,140,.12)";
      for (let i = 0; i < 6; i++) c.fillRect(60 + i * 150, h * 0.18, 80, h * 0.5);
      c.fillStyle = "rgba(0,0,0,.35)";
      c.fillRect(0, h * 0.78, w, h * 0.22);
    }),
    make("gaming", "Gaming", (c, w, h) => {
      grad([[0, "#05010f"], [1, "#12063a"]], 0.4)(c, w, h);
      glow(c, 200, 420, 300, "rgba(0,255,200,.4)");
      glow(c, 780, 140, 320, "rgba(255,0,170,.4)");
      c.strokeStyle = "rgba(120,255,230,.18)";
      c.lineWidth = 1;
      for (let x = 0; x < w; x += 48) {
        c.beginPath();
        c.moveTo(x, h * 0.62);
        c.lineTo(w / 2 + (x - w / 2) * 2.6, h);
        c.stroke();
      }
      for (let y = h * 0.62; y < h; y += 28 + (y - h * 0.62) * 0.2) {
        c.beginPath();
        c.moveTo(0, y);
        c.lineTo(w, y);
        c.stroke();
      }
    }),
    make("beach", "Beach", (c, w, h) => {
      grad([[0, "#8fe3ff"], [0.5, "#e9fbff"], [0.52, "#2bb7d6"], [0.72, "#0e86b4"], [0.73, "#f3dfa8"], [1, "#e0c27a"]], 0.02)(c, w, h);
      glow(c, 760, 100, 170, "rgba(255,248,190,.9)");
      c.fillStyle = "rgba(255,255,255,.55)";
      for (let i = 0; i < 4; i++) c.fillRect(30 + i * 230, h * 0.7 + (i % 2) * 6, 170, 5);
    }),
    make("cozy", "Cozy room", (c, w, h) => {
      grad([[0, "#3a2418"], [1, "#1a0f0a"]], 0.2)(c, w, h);
      glow(c, 220, 190, 230, "rgba(255,190,100,.6)");
      glow(c, 760, 170, 200, "rgba(255,170,80,.4)");
      c.fillStyle = "rgba(255,255,255,.07)";
      c.fillRect(w * 0.55, h * 0.18, w * 0.3, h * 0.36);
      c.fillStyle = "rgba(0,0,0,.35)";
      c.fillRect(0, h * 0.8, w, h * 0.2);
    }),
  ];
}
