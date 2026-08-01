import { useCallback, useEffect, useRef, useState } from "react";
import { AudioEngine, type AudioFeatures } from "./audio/AudioEngine";
import { PaintEngine } from "./paint/PaintEngine";
import { PALETTES, DEFAULT_PALETTE, type Palette } from "./paint/palettes";

type Status = "idle" | "mic" | "file";

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioEngine | null>(null);
  const paintRef = useRef<PaintEngine | null>(null);
  const rafRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState<Status>("idle");
  const [palette, setPalette] = useState<Palette>(DEFAULT_PALETTE);
  const [error, setError] = useState<string | null>(null);
  const [showIntro, setShowIntro] = useState(true);
  const [features, setFeatures] = useState<AudioFeatures | null>(null);

  // Set up engines + render loop once.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const paint = new PaintEngine(canvas, DEFAULT_PALETTE);
    paintRef.current = paint;
    const audio = new AudioEngine();
    audioRef.current = audio;
    paint.clear();

    let last = performance.now();
    let uiAcc = 0;
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      const engine = paintRef.current!;
      if (audioRef.current?.source) {
        const f = audioRef.current.read();
        engine.frame(f);
        // Throttle React state updates for the readout to ~10fps.
        uiAcc += dt;
        if (uiAcc > 100) {
          uiAcc = 0;
          setFeatures(f);
        }
      } else {
        engine.idleFrame();
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const onResize = () => paintRef.current?.resize();
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", onResize);
      audioRef.current?.stop();
    };
  }, []);

  // Keep paint engine palette in sync.
  useEffect(() => {
    paintRef.current?.setPalette(palette);
  }, [palette]);

  const startMic = useCallback(async () => {
    setError(null);
    try {
      await audioRef.current!.startMic();
      paintRef.current!.clear();
      setStatus("mic");
      setShowIntro(false);
    } catch {
      setError(
        "Microphone access was blocked. Allow mic permission, or upload an audio file instead."
      );
    }
  }, []);

  const onPickFile = useCallback(() => fileInputRef.current?.click(), []);

  const onFile = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const el = await audioRef.current!.startFile(file);
      paintRef.current!.clear();
      setStatus("file");
      setShowIntro(false);
      el.addEventListener("ended", () => setStatus("idle"));
    } catch {
      setError("Could not play that file. Try an MP3 or WAV.");
    }
    e.target.value = "";
  }, []);

  const stop = useCallback(async () => {
    await audioRef.current?.stop();
    setStatus("idle");
    setFeatures(null);
  }, []);

  const savePNG = useCallback(() => {
    const data = paintRef.current?.toPNG();
    if (!data) return;
    const a = document.createElement("a");
    a.href = data;
    a.download = `sound-for-all-${Date.now()}.png`;
    a.click();
  }, []);

  const clearCanvas = useCallback(() => paintRef.current?.clear(), []);

  const live = status !== "idle";

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" aria-hidden="true" />

      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={onFile}
        style={{ display: "none" }}
      />

      {showIntro && (
        <div className="intro">
          <div className="intro-card">
            <div className="eyebrow">A synesthetic painting engine</div>
            <h1>
              Sound for <span className="grad">All</span>
            </h1>
            <p>
              Music, made visible. Play a song or use your voice, and watch it
              paint an evolving artwork in real time — so everyone, including
              those who can't hear, can experience the shape of sound.
            </p>
            <div className="cta-row">
              <button className="btn primary" onClick={startMic}>
                Use microphone
              </button>
              <button className="btn" onClick={onPickFile}>
                Upload a song
              </button>
            </div>
            {error && <div className="error">{error}</div>}
            <div className="hint">
              Tip: play music near your mic, or upload an MP3. Then hit save to
              keep the artwork.
            </div>
          </div>
        </div>
      )}

      {!showIntro && (
        <header className="topbar">
          <div className="brand">
            Sound for <span className="grad">All</span>
          </div>
          <div className="palettes" role="group" aria-label="Palette">
            {PALETTES.map((p) => (
              <button
                key={p.id}
                className={`swatch ${palette.id === p.id ? "active" : ""}`}
                title={p.name}
                onClick={() => setPalette(p)}
                style={{
                  background: `hsl(${(p.hueShift + 200 + 360) % 360}, ${p.sat}%, ${p.light}%)`,
                }}
              >
                <span className="sr-only">{p.name}</span>
              </button>
            ))}
          </div>
        </header>
      )}

      {!showIntro && (
        <div className="dock">
          {!live ? (
            <>
              <button className="btn primary" onClick={startMic}>
                Mic
              </button>
              <button className="btn" onClick={onPickFile}>
                Upload
              </button>
            </>
          ) : (
            <button className="btn" onClick={stop}>
              Stop
            </button>
          )}
          <button className="btn ghost" onClick={clearCanvas}>
            Clear
          </button>
          <button className="btn accent" onClick={savePNG}>
            Save artwork
          </button>
        </div>
      )}

      {!showIntro && features && (
        <div className="readout" aria-live="polite">
          <Meter label="Bass" value={features.bass} />
          <Meter label="Mid" value={features.mid} />
          <Meter label="Treble" value={features.treble} />
          <div className="pitch">
            <span
              className="dot"
              style={{ background: `hsl(${features.hue}, 90%, 60%)` }}
            />
            {features.dominantHz > 0
              ? `${Math.round(features.dominantHz)} Hz`
              : "—"}
          </div>
        </div>
      )}

      {error && !showIntro && <div className="error floating">{error}</div>}
    </div>
  );
}

function Meter({ label, value }: { label: string; value: number }) {
  return (
    <div className="meter">
      <span className="meter-label">{label}</span>
      <span className="meter-track">
        <span className="meter-fill" style={{ width: `${Math.min(100, value * 100)}%` }} />
      </span>
    </div>
  );
}
