// A palette shapes the mood of the artwork. `hueShift` rotates the pitch-derived
// hue, `sat`/`light` set base HSL, and `background` is the canvas fade color.

export interface Palette {
  id: string;
  name: string;
  hueShift: number;
  sat: number;
  light: number;
  background: string; // rgb without alpha, e.g. "6, 8, 20"
}

export const PALETTES: Palette[] = [
  {
    id: "aurora",
    name: "Aurora",
    hueShift: 0,
    sat: 85,
    light: 60,
    background: "6, 10, 24",
  },
  {
    id: "ember",
    name: "Ember",
    hueShift: -40,
    sat: 90,
    light: 55,
    background: "18, 6, 8",
  },
  {
    id: "spectrum",
    name: "Spectrum",
    hueShift: 60,
    sat: 95,
    light: 62,
    background: "4, 4, 8",
  },
  {
    id: "mono",
    name: "Ink",
    hueShift: 0,
    sat: 12,
    light: 72,
    background: "10, 10, 12",
  },
];

export const DEFAULT_PALETTE = PALETTES[0];
