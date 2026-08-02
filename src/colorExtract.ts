// Sample an image (same-origin) and derive a small palette: two vibrant accent
// colors and a dark background tint. Used to theme the whole scene from cover art.

export interface Palette {
  from: string; // hsl() accent A
  to: string; // hsl() accent B
  fromHue: number;
  toHue: number;
  bg: string; // "r, g, b" dark background
}

function rgbToHsl(r: number, g: number, b: number) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
  }
  h = (h * 60 + 360) % 360;
  const l = (max + min) / 2;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  return { h, s, l };
}

export function extractPalette(src: string): Promise<Palette> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const size = 32;
      const c = document.createElement("canvas");
      c.width = size;
      c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) return reject(new Error("no ctx"));
      ctx.drawImage(img, 0, 0, size, size);
      const data = ctx.getImageData(0, 0, size, size).data;

      let ar = 0;
      let ag = 0;
      let ab = 0;
      let n = 0;
      let best = { score: -1, h: 265, s: 0.8, l: 0.6 };
      let second = { score: -1, h: 175, s: 0.8, l: 0.6 };

      for (let i = 0; i < data.length; i += 4) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        ar += r;
        ag += g;
        ab += b;
        n++;
        const { h, s, l } = rgbToHsl(r, g, b);
        // Prefer vibrant, mid-bright pixels for accents.
        const score = s * (1 - Math.abs(l - 0.55) * 1.4);
        if (score > best.score) {
          if (Math.abs(((h - best.h + 540) % 360) - 180) > 40) {
            second = best;
          }
          best = { score, h, s, l };
        } else if (
          score > second.score &&
          Math.abs(((h - best.h + 540) % 360) - 180) > 40
        ) {
          second = { score, h, s, l };
        }
      }

      const avgR = ar / n;
      const avgG = ag / n;
      const avgB = ab / n;
      const bgHsl = rgbToHsl(avgR, avgG, avgB);
      // Deep, slightly-tinted background from the average color.
      const bg = hslToRgbStr(bgHsl.h, Math.min(0.5, bgHsl.s), 0.05);

      const clampS = (s: number) => Math.round(Math.min(1, Math.max(0.55, s)) * 100);
      resolve({
        from: `hsl(${Math.round(best.h)}, ${clampS(best.s)}%, 60%)`,
        to: `hsl(${Math.round(second.h)}, ${clampS(second.s)}%, 60%)`,
        fromHue: best.h,
        toHue: second.h,
        bg,
      });
    };
    img.onerror = reject;
    img.src = src;
  });
}

function hslToRgbStr(h: number, s: number, l: number): string {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const to = (v: number) => Math.round((v + m) * 255);
  return `${to(r)}, ${to(g)}, ${to(b)}`;
}
