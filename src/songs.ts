// Built-in playlist. Audio is bundled locally (same-origin) so the Web Audio
// analyser can read it without CORS tainting. Tracks are by SoundHelix
// (Tobias Rebmann), free to use with attribution; titles are our own labels.

export interface Song {
  id: string;
  title: string;
  artist: string;
  src: string;
  // Album cover image (colors are sampled from it at runtime).
  cover?: string;
  // Fallback gradient colors (used before the image loads / for uploads & mic).
  coverFrom: string;
  coverTo: string;
}

// Parse a #rrggbb string into an HSL triple.
export function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const m = hex.replace("#", "");
  const r = parseInt(m.slice(0, 2), 16) / 255;
  const g = parseInt(m.slice(2, 4), 16) / 255;
  const b = parseInt(m.slice(4, 6), 16) / 255;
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
  return { h, s: s * 100, l: l * 100 };
}

export const SONGS: Song[] = [
  {
    id: "nebula",
    title: "Nebula",
    artist: "SoundHelix",
    src: "/songs/song1.mp3",
    cover: "/covers/cover1.png",
    coverFrom: "#7c5cff",
    coverTo: "#46e0d0",
  },
  {
    id: "neon-tide",
    title: "Neon Tide",
    artist: "SoundHelix",
    src: "/songs/song2.mp3",
    cover: "/covers/cover2.png",
    coverFrom: "#ff5f9e",
    coverTo: "#7c5cff",
  },
  {
    id: "golden-hour",
    title: "Golden Hour",
    artist: "SoundHelix",
    src: "/songs/song3.mp3",
    cover: "/covers/cover3.png",
    coverFrom: "#ff9f6b",
    coverTo: "#ff5f9e",
  },
  {
    id: "velvet",
    title: "Velvet",
    artist: "SoundHelix",
    src: "/songs/song4.mp3",
    cover: "/covers/cover4.png",
    coverFrom: "#46e0d0",
    coverTo: "#3b82f6",
  },
  {
    id: "prism-dust",
    title: "Prism Dust",
    artist: "SoundHelix",
    src: "/songs/song5.mp3",
    cover: "/covers/cover5.png",
    coverFrom: "#c084fc",
    coverTo: "#f472b6",
  },
];
