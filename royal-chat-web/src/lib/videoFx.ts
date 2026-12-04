// Video effects for calls, all done on the person's own device: background blur or picture, "touch up" and low-light boost.
// The segmentation model (about 250 KB) and its engine are downloaded once from Google's public CDN; no video leaves the device.
export type Fx = { bg: "none" | "blur" | "blur-strong" | "image"; image: string | null; touchUp: boolean; light: boolean };
export const NO_FX: Fx = { bg: "none", image: null, touchUp: false, light: false };
export const fxActive = (f: Fx) => f.bg !== "none" || f.touchUp || f.light;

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
    if (!f.touchUp && !f.light) return "none";
    return `brightness(${f.light ? 1.28 : 1.03}) contrast(${f.light ? 1.08 : 1.04}) saturate(1.08)${f.touchUp ? " blur(0.7px)" : ""}`;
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
  ];
}
