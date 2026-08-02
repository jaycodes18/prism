// PaintEngine renders the evolving generative artwork. Color is a full-spectrum
// rainbow derived from the audio's own frequency content, so every mode visibly
// tracks the music. Techniques: polar spectrum with rotation + mirror symmetry,
// smooth quadratic curves, layered additive glow, and temporal damping.

import type { AudioFeatures } from "../audio/AudioEngine";
import { BACKGROUND, type PaintMode } from "./palettes";

const SAMPLES = 192; // resolution of the smoothed spectrum/waveform curves

interface Pt {
  x: number;
  y: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
  alpha: number;
}

interface Star {
  x: number;
  y: number;
  z: number; // depth, 1 (far) -> 0 (near)
  px: number; // previous projected x
  py: number;
  hue: number;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  baseR: number;
  hue: number;
  vx: number;
  vy: number;
  seed: number; // per-blob phase for morphing + iridescence
  hl: number; // highlight offset factor
}

export class PaintEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private t = 0;
  private dpr = 1;
  mode: PaintMode;

  private sBass = 0;
  private sMid = 0;
  private sTreble = 0;
  private sVol = 0;
  private hueDrift = 0;
  private beatEnv = 0; // decays after each beat, drives punchy reactions

  // Palette derived from the current cover art (two hues to blend between).
  private hueA = 265;
  private hueB = 175;
  private bg = BACKGROUND; // "r, g, b" background tint from the cover

  private spec = new Float32Array(SAMPLES);
  private peak = new Float32Array(SAMPLES);
  private wave = new Float32Array(SAMPLES);
  private particles: Particle[] = [];
  private bubbles: Bubble[] = [];
  private stars: Star[] = []; // warp mode
  private warpSpeed = 0;

  constructor(canvas: HTMLCanvasElement, mode: PaintMode) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.mode = mode;
    this.resize();
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = dpr;
    const { clientWidth, clientHeight } = this.canvas;
    this.canvas.width = Math.floor(clientWidth * dpr);
    this.canvas.height = Math.floor(clientHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private get w() {
    return this.canvas.width / this.dpr;
  }
  private get h() {
    return this.canvas.height / this.dpr;
  }

  clear(): void {
    this.particles = [];
    this.bubbles = [];
    this.stars = [];
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.ctx.globalCompositeOperation = "source-over";
    this.ctx.fillStyle = `rgb(${this.bg})`;
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  setMode(m: PaintMode): void {
    this.mode = m;
    this.particles = [];
    this.bubbles = [];
    this.stars = [];
  }

  setTheme(hueA: number, hueB: number): void {
    this.hueA = hueA;
    this.hueB = hueB;
  }

  setBackground(rgb: string): void {
    this.bg = rgb;
  }

  // Blend between the two cover hues along norm (shortest path) + gentle drift.
  private hueAt(norm: number, _spread = 0): number {
    let d = (((this.hueB - this.hueA + 540) % 360) - 180);
    return (this.hueA + d * norm + this.hueDrift * 0.25 + 720) % 360;
  }

  private updateCurves(f: AudioFeatures): void {
    const bins = f.spectrum.length;
    const usable = Math.floor(bins * 0.62);
    for (let i = 0; i < SAMPLES; i++) {
      const norm = i / (SAMPLES - 1);
      const bin = Math.min(usable - 1, Math.floor(Math.pow(norm, 1.35) * usable));
      const target = f.spectrum[bin] / 255;
      // Temporal damping: fast attack, slow release for fluid motion.
      this.spec[i] =
        target > this.spec[i]
          ? this.spec[i] * 0.4 + target * 0.6
          : this.spec[i] * 0.82 + target * 0.18;
      this.peak[i] = Math.max(this.peak[i] * 0.95, this.spec[i]);

      const wbin = Math.floor(norm * (f.waveform.length - 1));
      const wtarget = (f.waveform[wbin] - 128) / 128;
      this.wave[i] = this.wave[i] * 0.45 + wtarget * 0.55;
    }
  }

  frame(f: AudioFeatures | null): void {
    this.t += 0.016;
    const ctx = this.ctx;

    if (f) {
      this.sBass = this.sBass * 0.86 + f.bass * 0.14;
      this.sMid = this.sMid * 0.86 + f.mid * 0.14;
      this.sTreble = this.sTreble * 0.8 + f.treble * 0.2;
      this.sVol = this.sVol * 0.86 + f.volume * 0.14;
      this.hueDrift = (this.hueDrift + 0.1 + f.treble * 0.4) % 360;
      this.beatEnv = f.beat ? 1 : this.beatEnv * 0.9;
      this.updateCurves(f);
    }

    // Trails.
    const fade =
      this.mode === "aurora" ? 0.13 : this.mode === "bubbles" ? 0.32 : this.mode === "warp" ? 0.22 : 0.09;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${this.bg}, ${fade})`;
    ctx.fillRect(0, 0, this.w, this.h);

    // Ambient depth glow.
    this.ambient();

    if (!f) {
      this.idle();
      return;
    }

    ctx.globalCompositeOperation = "lighter";
    switch (this.mode) {
      case "warp":
        this.drawWarp(f);
        break;
      case "bloom":
        this.drawBloom(f);
        break;
      case "ribbons":
        this.drawRibbons();
        break;
      case "aurora":
        this.drawAurora();
        break;
      case "bubbles":
        this.drawBubbles(f);
        break;
    }
    ctx.globalCompositeOperation = "source-over";
  }

  private ambient(): void {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "lighter";
    const cx = this.w / 2;
    const cy = this.h / 2;
    const r = Math.max(this.w, this.h) * 0.7;
    const hue = this.hueAt(0.2, 60);
    const a = 0.03 + this.sBass * 0.07;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `hsla(${hue}, 90%, 55%, ${a})`);
    g.addColorStop(1, `hsla(${hue}, 90%, 55%, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalCompositeOperation = "source-over";
  }

  // ---------- Warp: hyperspace tunnel of streaking light ----------
  private drawWarp(f: AudioFeatures): void {
    const ctx = this.ctx;
    const cx = this.w / 2;
    const cy = this.h / 2;
    const focal = Math.min(this.w, this.h) * 0.9;

    // Seed a fixed field of stars once.
    if (this.stars.length === 0) {
      for (let i = 0; i < 320; i++) this.stars.push(this.newStar());
    }

    // Speed rides the music, with a hard surge on every beat.
    const target = 0.006 + this.sVol * 0.03 + this.sBass * 0.02;
    this.warpSpeed += ((target + (f.beat ? 0.06 : 0)) - this.warpSpeed) * 0.2;

    // Beat flash at the vanishing point.
    if (this.beatEnv > 0.05) {
      const r = focal * 0.5 * this.beatEnv;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `hsla(${this.hueAt(0.5)}, 100%, 75%, ${0.25 * this.beatEnv})`);
      g.addColorStop(1, `hsla(${this.hueAt(0.5)}, 100%, 70%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.lineCap = "round";
    for (const s of this.stars) {
      s.z -= this.warpSpeed;
      if (s.z <= 0.02) {
        Object.assign(s, this.newStar());
        s.z = 1;
      }
      const scale = focal / (s.z * focal);
      const x = cx + s.x * scale;
      const y = cy + s.y * scale;
      const near = 1 - s.z; // 0 far -> 1 near
      // Streak from previous projected position for motion blur.
      const width = 0.4 + near * 3.2;
      ctx.strokeStyle = `hsla(${s.hue}, 100%, ${55 + near * 25}%, ${0.15 + near * 0.75})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(s.px, s.py);
      ctx.lineTo(x, y);
      ctx.stroke();
      s.px = x;
      s.py = y;
    }
  }

  private newStar(): Star {
    const spread = Math.min(this.w, this.h);
    const x = (Math.random() - 0.5) * spread;
    const y = (Math.random() - 0.5) * spread;
    return {
      x,
      y,
      z: Math.random() * 0.6 + 0.4,
      px: this.w / 2,
      py: this.h / 2,
      hue: this.hueAt(Math.random()),
    };
  }

  // ---------- Bloom: soft blooming flowers of light ----------
  private drawBloom(f: AudioFeatures): void {
    const ctx = this.ctx;

    // Spawn soft orbs that grow then fade (a "bloom"), seeded by loudness/beats.
    const spawn = this.sVol * 0.9 + (f.beat ? 2 : 0);
    let toSpawn = spawn;
    while (toSpawn > 0) {
      if (Math.random() < toSpawn) {
        const norm = Math.random();
        this.particles.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -0.1 - Math.random() * 0.3,
          life: 0,
          maxLife: 70 + Math.random() * 90,
          size: 60 + norm * 150 + this.sBass * 120 + (f.beat ? 60 : 0),
          hue: this.hueAt(norm, 330),
          alpha: 0.1 + this.sVol * 0.12,
        });
      }
      toSpawn -= 1;
    }
    this.cap(this.particles, 220);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life++;
      const k = p.life / p.maxLife;
      if (k >= 1) {
        this.particles.splice(i, 1);
        continue;
      }
      // Grow-then-shrink envelope for a gentle bloom.
      const env = Math.sin(Math.PI * k);
      const r = p.size * (0.35 + env * 0.65);
      const a = p.alpha * env;
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      g.addColorStop(0, `hsla(${p.hue}, 100%, 70%, ${a})`);
      g.addColorStop(0.5, `hsla(${p.hue}, 100%, 62%, ${a * 0.4})`);
      g.addColorStop(1, `hsla(${p.hue}, 100%, 60%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- Ribbons: flowing 3D twisting silk (spine -> normals -> quads) ----------
  private drawRibbons(): void {
    const ctx = this.ctx;
    // Darker "backs" need to occlude, so paint over the trail rather than add.
    ctx.globalCompositeOperation = "source-over";
    const ribbons = 4;
    const seg = 60;
    const midY = this.h / 2;
    // Beats billow the ribbons and speed up the twist.
    const react = 0.7 + this.sVol * 0.8 + this.beatEnv * 0.6;
    const flow = this.t * (0.5 + this.sBass * 0.5 + this.beatEnv * 0.4);

    for (let l = 0; l < ribbons; l++) {
      const seed = l * 2.3;
      const baseY = midY + (l - (ribbons - 1) / 2) * this.h * 0.14;
      const amp = this.h * (0.1 + l * 0.015) * react;
      const halfW = this.h * (0.03 + this.sVol * 0.02);

      // Spine (centerline) of the ribbon.
      const spine: Pt[] = [];
      for (let i = 0; i <= seg; i++) {
        const nx = i / seg;
        const x = nx * this.w;
        const y =
          baseY +
          Math.sin(nx * 2.4 + flow + seed) * amp +
          Math.sin(nx * 4.1 - flow * 0.8 + seed) * amp * 0.45 +
          Math.cos(nx * 1.2 + flow * 0.5 + seed) * amp * 0.3;
        spine.push({ x, y });
      }

      // Edges from perpendicular normals, twisted by a signed width.
      const top: Pt[] = [];
      const bot: Pt[] = [];
      const twist: number[] = [];
      for (let i = 0; i <= seg; i++) {
        const a = spine[Math.max(0, i - 1)];
        const b = spine[Math.min(seg, i + 1)];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const nxn = -dy / len;
        const nyn = dx / len;
        const nx = i / seg;
        // Signed twist -> when negative the ribbon turns edge-on (3D).
        const tw = Math.sin(nx * 5 + flow * 1.3 + seed);
        twist.push(tw);
        const hw = halfW * tw;
        top.push({ x: spine[i].x + nxn * hw, y: spine[i].y + nyn * hw });
        bot.push({ x: spine[i].x - nxn * hw, y: spine[i].y - nyn * hw });
      }

      for (let i = 0; i < seg; i++) {
        const nx = i / seg;
        const hue = this.hueAt(nx + l * 0.08);
        // Lightness follows the twist -> front faces bright, backs dark = depth.
        const light = 40 + twist[i] * 26;
        ctx.fillStyle = `hsla(${hue}, 92%, ${light}%, 0.9)`;
        ctx.beginPath();
        ctx.moveTo(top[i].x, top[i].y);
        ctx.lineTo(top[i + 1].x, top[i + 1].y);
        ctx.lineTo(bot[i + 1].x, bot[i + 1].y);
        ctx.lineTo(bot[i].x, bot[i].y);
        ctx.closePath();
        ctx.fill();

        // Bright edge where the ribbon turns, for a silky specular line.
        if (Math.abs(twist[i]) > 0.55) {
          ctx.strokeStyle = `hsla(${hue}, 100%, 88%, 0.5)`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(top[i].x, top[i].y);
          ctx.lineTo(top[i + 1].x, top[i + 1].y);
          ctx.stroke();
        }
      }
    }
  }

  // ---------- Aurora: flowing northern-lights curtains ----------
  private drawAurora(): void {
    const ctx = this.ctx;
    const layers = 4;
    for (let l = 0; l < layers; l++) {
      const speed = 0.6 + l * 0.35;
      const baseY = this.h * (0.5 + l * 0.1);
      const amp = this.h * (0.18 + l * 0.03);
      const pts: Pt[] = [];
      for (let i = 0; i < SAMPLES; i++) {
        const nx = i / (SAMPLES - 1);
        const travel =
          Math.sin(nx * 6 - this.t * speed) * 0.6 +
          Math.sin(nx * 2.3 - this.t * speed * 0.6) * 0.4;
        const react = this.spec[i];
        const y = baseY - travel * amp - react * this.h * 0.26;
        pts.push({ x: nx * this.w, y });
      }
      const hue = this.hueAt(l / layers + this.t * 0.02, 200);
      ctx.beginPath();
      this.curve(pts);
      ctx.lineTo(this.w, this.h);
      ctx.lineTo(0, this.h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, baseY - amp, 0, this.h);
      grad.addColorStop(0, `hsla(${hue}, 100%, 70%, ${0.22 + this.sVol * 0.18})`);
      grad.addColorStop(0.4, `hsla(${(hue + 30) % 360}, 100%, 60%, ${0.1})`);
      grad.addColorStop(1, `hsla(${(hue + 30) % 360}, 100%, 55%, 0)`);
      ctx.fillStyle = grad;
      ctx.fill();
    }
  }

  // ---------- Bubbles: iridescent morphing "metamorphic" blobs ----------
  private drawBubbles(f: AudioFeatures): void {
    const COUNT = 22;

    if (this.bubbles.length === 0) {
      for (let i = 0; i < COUNT; i++) {
        const ang = Math.random() * Math.PI * 2;
        const sp = 0.4 + Math.random() * 0.6;
        // Smaller blobs than before.
        const baseR = 14 + Math.random() * 26;
        this.bubbles.push({
          x: Math.random() * this.w,
          y: Math.random() * this.h,
          r: baseR,
          baseR,
          hue: Math.random() * 360,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp,
          seed: Math.random() * Math.PI * 2,
          hl: 0.32 + Math.random() * 0.08,
        });
      }
    }

    if (f.beat) {
      for (const b of this.bubbles) {
        const ang = Math.random() * Math.PI * 2;
        b.vx += Math.cos(ang) * 1.3;
        b.vy += Math.sin(ang) * 1.3;
      }
    }

    // Separation to keep them spaced.
    for (let i = 0; i < this.bubbles.length; i++) {
      for (let j = i + 1; j < this.bubbles.length; j++) {
        const a = this.bubbles[i];
        const b = this.bubbles[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const minGap = a.r + b.r + 30;
        if (dist < minGap) {
          const push = ((minGap - dist) / dist) * 0.5;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }

    for (const b of this.bubbles) {
      const speed = Math.hypot(b.vx, b.vy) || 0.001;
      const desired = 0.7 + this.sVol * 1.2;
      const f2 = (speed * 0.95 + desired * 0.05) / speed;
      b.vx *= f2;
      b.vy *= f2;
      b.x += b.vx;
      b.y += b.vy;
      if (b.x < b.r) {
        b.x = b.r;
        b.vx = Math.abs(b.vx);
      } else if (b.x > this.w - b.r) {
        b.x = this.w - b.r;
        b.vx = -Math.abs(b.vx);
      }
      if (b.y < b.r) {
        b.y = b.r;
        b.vy = Math.abs(b.vy);
      } else if (b.y > this.h - b.r) {
        b.y = this.h - b.r;
        b.vy = -Math.abs(b.vy);
      }
      b.r = b.baseR * (1 + this.sBass * 0.18 + this.beatEnv * 0.12);
      this.drawBlob(b);
    }
  }

  // A single iridescent glass blob: morphing outline + conic rainbow sheen,
  // sphere shading, rim light and a specular highlight.
  private drawBlob(b: Bubble): void {
    const ctx = this.ctx;
    const r = b.r;
    const N = 26;

    // Morphing organic outline.
    const pts: Pt[] = [];
    for (let k = 0; k < N; k++) {
      const ang = (k / N) * Math.PI * 2;
      const wob =
        1 +
        0.16 * Math.sin(ang * 3 + this.t * 1.1 + b.seed) +
        0.1 * Math.sin(ang * 5 - this.t * 0.8 + b.seed) +
        0.06 * Math.cos(ang * 2 + this.t * 0.5);
      pts.push({ x: b.x + Math.cos(ang) * r * wob, y: b.y + Math.sin(ang) * r * wob });
    }

    ctx.save();
    // Clip to the blob so all the sheen layers stay inside its shape.
    ctx.beginPath();
    const mid0 = { x: (pts[N - 1].x + pts[0].x) / 2, y: (pts[N - 1].y + pts[0].y) / 2 };
    ctx.moveTo(mid0.x, mid0.y);
    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const mx = (pts[i].x + pts[next].x) / 2;
      const my = (pts[i].y + pts[next].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.closePath();
    ctx.clip();

    ctx.globalCompositeOperation = "source-over";

    // Dark glassy base.
    ctx.fillStyle = "rgba(6, 6, 12, 1)";
    ctx.fillRect(b.x - r * 1.6, b.y - r * 1.6, r * 3.2, r * 3.2);

    // Iridescent oil-slick sheen via a rotating conic rainbow.
    const rot = this.t * 0.35 + b.seed + this.sTreble * 1.5;
    const conic = (ctx as unknown as {
      createConicGradient: (a: number, x: number, y: number) => CanvasGradient;
    }).createConicGradient(rot, b.x, b.y);
    const shift = this.hueDrift;
    for (let i = 0; i <= 6; i++) {
      const h = (b.hue + shift + i * 60) % 360;
      conic.addColorStop(i / 6, `hsla(${h}, 95%, 60%, 0.9)`);
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = conic;
    ctx.fillRect(b.x - r * 1.6, b.y - r * 1.6, r * 3.2, r * 3.2);

    // Second, offset rainbow for richer swirl.
    const conic2 = (ctx as unknown as {
      createConicGradient: (a: number, x: number, y: number) => CanvasGradient;
    }).createConicGradient(-rot * 0.6, b.x - r * 0.2, b.y + r * 0.2);
    for (let i = 0; i <= 6; i++) {
      const h = (b.hue + shift + 180 + i * 60) % 360;
      conic2.addColorStop(i / 6, `hsla(${h}, 95%, 58%, 0.35)`);
    }
    ctx.fillStyle = conic2;
    ctx.fillRect(b.x - r * 1.6, b.y - r * 1.6, r * 3.2, r * 3.2);

    // Sphere shading: darken the edges for a 3D glass volume.
    ctx.globalCompositeOperation = "source-over";
    const shade = ctx.createRadialGradient(
      b.x - r * 0.35,
      b.y - r * 0.35,
      r * 0.1,
      b.x,
      b.y,
      r * 1.3
    );
    shade.addColorStop(0, "rgba(255,255,255,0.0)");
    shade.addColorStop(0.6, "rgba(0,0,0,0.0)");
    shade.addColorStop(1, "rgba(0,0,0,0.65)");
    ctx.fillStyle = shade;
    ctx.fillRect(b.x - r * 1.6, b.y - r * 1.6, r * 3.2, r * 3.2);

    // Specular highlight.
    const hx = b.x - r * b.hl;
    const hy = b.y - r * b.hl;
    ctx.globalCompositeOperation = "lighter";
    const spec = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 0.5);
    spec.addColorStop(0, "rgba(255,255,255,0.85)");
    spec.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = spec;
    ctx.beginPath();
    ctx.arc(hx, hy, r * 0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Bright iridescent rim on top of the clip.
    ctx.globalCompositeOperation = "lighter";
    ctx.beginPath();
    ctx.moveTo(mid0.x, mid0.y);
    for (let i = 0; i < N; i++) {
      const next = (i + 1) % N;
      const mx = (pts[i].x + pts[next].x) / 2;
      const my = (pts[i].y + pts[next].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.closePath();
    ctx.strokeStyle = `hsla(${(b.hue + this.hueDrift + 200) % 360}, 100%, 80%, 0.5)`;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.globalCompositeOperation = "source-over";
  }

  // ---------- Shared ----------
  private curve(pts: Pt[]): void {
    const ctx = this.ctx;
    if (pts.length < 2) return;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 2; i++) {
      const xc = (pts[i].x + pts[i + 1].x) / 2;
      const yc = (pts[i].y + pts[i + 1].y) / 2;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, xc, yc);
    }
    const n = pts.length;
    ctx.quadraticCurveTo(pts[n - 2].x, pts[n - 2].y, pts[n - 1].x, pts[n - 1].y);
  }

  private cap<T>(arr: T[], max: number): void {
    if (arr.length > max) arr.splice(0, arr.length - max);
  }

  // A single soft glow that breathes behind the cover when nothing is playing.
  private idle(): void {
    const ctx = this.ctx;
    const cx = this.w / 2;
    const cy = this.h / 2;
    const minDim = Math.min(this.w, this.h);
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 0.9);
    const r = minDim * (0.34 + pulse * 0.05);
    ctx.globalCompositeOperation = "lighter";
    const hue = this.hueAt(0.5);
    const g = ctx.createRadialGradient(cx, cy, minDim * 0.05, cx, cy, r);
    g.addColorStop(0, `hsla(${hue}, 90%, 62%, ${0.16 + pulse * 0.08})`);
    g.addColorStop(0.5, `hsla(${(hue + 40) % 360}, 90%, 58%, ${0.06 + pulse * 0.03})`);
    g.addColorStop(1, `hsla(${hue}, 90%, 55%, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  toPNG(): string {
    return this.canvas.toDataURL("image/png");
  }
}
