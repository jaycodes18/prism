// PaintEngine renders the evolving generative artwork. It reads AudioFeatures
// each frame and drives a flow-field particle system with additive glow.
// The canvas is never fully cleared; a translucent fade leaves trails so the
// piece accumulates into a lasting "painting" of the sound.

import type { AudioFeatures } from "../audio/AudioEngine";
import type { Palette } from "./palettes";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  hue: number;
  sat: number;
  light: number;
  glow: boolean;
}

export class PaintEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private particles: Particle[] = [];
  private t = 0;
  private dpr = 1;
  palette: Palette;

  constructor(canvas: HTMLCanvasElement, palette: Palette) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("2D canvas context unavailable");
    this.ctx = ctx;
    this.palette = palette;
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
    this.ctx.fillStyle = `rgb(${this.palette.background})`;
    this.ctx.fillRect(0, 0, this.w, this.h);
  }

  setPalette(p: Palette): void {
    this.palette = p;
  }

  // Flow field: smooth pseudo-noise angle from position + time.
  private flowAngle(x: number, y: number): number {
    const s = 0.0016;
    return (
      Math.sin(x * s + this.t * 0.6) +
      Math.cos(y * s - this.t * 0.4) +
      Math.sin((x + y) * s * 0.5 + this.t * 0.2)
    ) * Math.PI;
  }

  private spawn(f: AudioFeatures): void {
    const cx = this.w / 2;
    const cy = this.h / 2;

    // Number of particles scales with loudness.
    const count = Math.floor(f.volume * 14);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      // Louder sound pushes emission outward from the center.
      const radius = Math.random() * Math.min(this.w, this.h) * 0.45 * (0.4 + f.volume);
      const x = cx + Math.cos(angle) * radius;
      const y = cy + Math.sin(angle) * radius;

      const hue = (f.hue + this.palette.hueShift + (Math.random() - 0.5) * 24 + 360) % 360;
      // Bass -> big slow blooms; treble -> small fast sparks.
      const bassBias = f.bass > f.treble;
      const size = bassBias
        ? 8 + f.bass * 46 + Math.random() * 10
        : 1 + f.treble * 6 + Math.random() * 2;
      const speed = bassBias ? 0.3 + f.bass * 0.8 : 1.5 + f.treble * 4;

      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0,
        maxLife: bassBias ? 90 + Math.random() * 90 : 30 + Math.random() * 30,
        size,
        hue,
        sat: this.palette.sat,
        light: this.palette.light + (bassBias ? -8 : 12),
        glow: !bassBias,
      });
    }

    // Beats emit a bright radial burst of sparks.
    if (f.beat) {
      const burst = 26;
      for (let i = 0; i < burst; i++) {
        const a = (i / burst) * Math.PI * 2;
        const sp = 3 + f.rawVolume * 6;
        this.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0,
          maxLife: 26 + Math.random() * 18,
          size: 2 + Math.random() * 2.5,
          hue: (f.hue + this.palette.hueShift + 180) % 360,
          sat: Math.min(100, this.palette.sat + 5),
          light: 70,
          glow: true,
        });
      }
    }

    // Cap total particles so long sessions stay smooth.
    if (this.particles.length > 2600) {
      this.particles.splice(0, this.particles.length - 2600);
    }
  }

  frame(f: AudioFeatures | null): void {
    this.t += 0.016;
    const ctx = this.ctx;

    // Translucent fade = trails. Quieter sound fades slower (art lingers).
    const fade = f ? 0.04 + (1 - f.volume) * 0.03 : 0.06;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${this.palette.background}, ${fade})`;
    ctx.fillRect(0, 0, this.w, this.h);

    if (f) this.spawn(f);

    ctx.globalCompositeOperation = "lighter";
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];

      // Advect along the flow field for organic, painterly motion.
      const a = this.flowAngle(p.x, p.y);
      p.vx += Math.cos(a) * 0.12;
      p.vy += Math.sin(a) * 0.12;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.x += p.vx;
      p.y += p.vy;
      p.life++;

      const k = 1 - p.life / p.maxLife;
      if (k <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      const alpha = (p.glow ? 0.9 : 0.5) * k;
      const r = p.size * (p.glow ? 1 : 1 + (1 - k) * 0.6);

      if (p.glow) {
        const grad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3);
        grad.addColorStop(0, `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${alpha})`);
        grad.addColorStop(1, `hsla(${p.hue}, ${p.sat}%, ${p.light}%, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `hsla(${p.hue}, ${p.sat}%, ${p.light}%, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }

  // Draw a subtle breathing orb so the canvas is alive before sound starts.
  idleFrame(): void {
    this.t += 0.016;
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = `rgba(${this.palette.background}, 0.12)`;
    ctx.fillRect(0, 0, this.w, this.h);

    const cx = this.w / 2;
    const cy = this.h / 2;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 1.2);
    const r = Math.min(this.w, this.h) * (0.06 + pulse * 0.02);
    ctx.globalCompositeOperation = "lighter";
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 4);
    const hue = (this.t * 12 + this.palette.hueShift) % 360;
    grad.addColorStop(0, `hsla(${hue}, ${this.palette.sat}%, ${this.palette.light}%, ${0.12 + pulse * 0.08})`);
    grad.addColorStop(1, `hsla(${hue}, ${this.palette.sat}%, ${this.palette.light}%, 0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  }

  toPNG(): string {
    return this.canvas.toDataURL("image/png");
  }
}
