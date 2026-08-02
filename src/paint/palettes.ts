// Visual configuration. Color is full-spectrum rainbow (no palette picker),
// derived from the audio's own frequency content so the art tracks the tune.

// Canvas fade color (deep near-black with a hint of blue).
export const BACKGROUND = "6, 8, 18";

export type PaintMode = "warp" | "bloom" | "ribbons" | "aurora" | "bubbles";

export interface ModeInfo {
  id: PaintMode;
  name: string;
}

export const MODES: ModeInfo[] = [
  { id: "warp", name: "Warp" },
  { id: "bloom", name: "Bloom" },
  { id: "ribbons", name: "Ribbons" },
  { id: "aurora", name: "Aurora" },
  { id: "bubbles", name: "Bubbles" },
];

export const DEFAULT_MODE: PaintMode = "warp";
