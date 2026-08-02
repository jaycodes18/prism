import { useCallback, useEffect, useRef, useState } from "react";
import { AudioEngine } from "./audio/AudioEngine";
import { PaintEngine } from "./paint/PaintEngine";
import { MODES, DEFAULT_MODE, type PaintMode } from "./paint/palettes";
import { SONGS, hexToHsl, type Song } from "./songs";
import { extractPalette } from "./colorExtract";

function fmt(sec: number): string {
  if (!isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const engineAudioRef = useRef<AudioEngine | null>(null);
  const paintRef = useRef<PaintEngine | null>(null);
  const rafRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const connectedRef = useRef(false);
  const objectUrlRef = useRef<string | null>(null);

  const [mode, setMode] = useState<PaintMode>(DEFAULT_MODE);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [micOn, setMicOn] = useState(false);
  const [showList, setShowList] = useState(false);
  const [custom, setCustom] = useState<Song | null>(null);

  const playingRef = useRef(false);
  const micRef = useRef(false);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    micRef.current = micOn;
  }, [micOn]);

  const song: Song = custom ?? SONGS[index];

  // Engine + render loop.
  useEffect(() => {
    const canvas = canvasRef.current!;
    const paint = new PaintEngine(canvas, DEFAULT_MODE);
    paintRef.current = paint;
    engineAudioRef.current = new AudioEngine();
    paint.clear();

    const loop = () => {
      try {
        const engine = paintRef.current!;
        const active = playingRef.current || micRef.current;
        if (active && engineAudioRef.current?.ready) {
          engine.frame(engineAudioRef.current.read());
        } else {
          engine.frame(null);
        }
      } catch (err) {
        // Never let a single bad frame permanently stop the animation.
        console.error("[Prism] frame error", err);
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const onResize = () => paintRef.current?.resize();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    paintRef.current?.setMode(mode);
  }, [mode]);

  // Theme the visuals + UI from the current cover art's colors.
  useEffect(() => {
    let cancelled = false;
    const root = document.documentElement.style;

    // Fallback theme from the gradient colors, applied immediately.
    const from = hexToHsl(song.coverFrom);
    const to = hexToHsl(song.coverTo);
    paintRef.current?.setTheme(from.h, to.h);
    root.setProperty("--accent", song.coverFrom);
    root.setProperty("--accent2", song.coverTo);

    // If there's cover art, sample its real colors and theme from those.
    if (song.cover) {
      extractPalette(song.cover)
        .then((p) => {
          if (cancelled) return;
          paintRef.current?.setTheme(p.fromHue, p.toHue);
          paintRef.current?.setBackground(p.bg);
          root.setProperty("--accent", p.from);
          root.setProperty("--accent2", p.to);
        })
        .catch(() => {});
    } else {
      paintRef.current?.setBackground("6, 8, 18");
    }
    return () => {
      cancelled = true;
    };
  }, [song.id, song.cover, song.coverFrom, song.coverTo]);

  useEffect(() => {
    if (audioElRef.current) audioElRef.current.volume = volume;
  }, [volume]);

  const ensureConnected = useCallback(async () => {
    const el = audioElRef.current!;
    const ae = engineAudioRef.current!;
    await ae.resume();
    if (!connectedRef.current) {
      ae.connectElement(el);
      connectedRef.current = true;
    }
  }, []);

  const playSong = useCallback(
    async (s: Song) => {
      const el = audioElRef.current!;
      if (micOn) {
        engineAudioRef.current?.stopMic();
        setMicOn(false);
      }
      await ensureConnected();
      if (objectUrlRef.current && s.src !== objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (el.src !== new URL(s.src, location.href).href) {
        el.src = s.src;
      }
      paintRef.current?.clear();
      try {
        await el.play();
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    },
    [ensureConnected, micOn]
  );

  const togglePlay = useCallback(async () => {
    const el = audioElRef.current!;
    if (!el.src) {
      await playSong(song);
      return;
    }
    await ensureConnected();
    if (el.paused) {
      await el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  }, [ensureConnected, playSong, song]);

  const goTo = useCallback(
    (i: number) => {
      const n = SONGS.length;
      const next = ((i % n) + n) % n;
      setCustom(null);
      setIndex(next);
      playSong(SONGS[next]);
    },
    [playSong]
  );

  const next = useCallback(() => goTo(index + 1), [goTo, index]);
  const prev = useCallback(() => {
    const el = audioElRef.current!;
    if (el.currentTime > 3) {
      el.currentTime = 0;
      return;
    }
    goTo(index - 1);
  }, [goTo, index]);

  const onSeek = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const el = audioElRef.current!;
    el.currentTime = Number(e.target.value);
    setCurrent(el.currentTime);
  }, []);

  const toggleMic = useCallback(async () => {
    const ae = engineAudioRef.current!;
    if (micOn) {
      ae.stopMic();
      setMicOn(false);
      return;
    }
    const el = audioElRef.current!;
    el.pause();
    setPlaying(false);
    try {
      await ae.startMic();
      paintRef.current?.clear();
      setMicOn(true);
      setCustom({
        id: "mic",
        title: "Live Microphone",
        artist: "You",
        src: "",
        coverFrom: "#22d3ee",
        coverTo: "#7c5cff",
      });
    } catch {
      setMicOn(false);
    }
  }, [micOn]);

  const onFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      const s: Song = {
        id: "upload",
        title: file.name.replace(/\.[^.]+$/, ""),
        artist: "Your upload",
        src: url,
        coverFrom: "#f472b6",
        coverTo: "#fb923c",
      };
      setCustom(s);
      await playSong(s);
      e.target.value = "";
    },
    [playSong]
  );

  const savePNG = useCallback(() => {
    const data = paintRef.current?.toPNG();
    if (!data) return;
    const a = document.createElement("a");
    a.href = data;
    a.download = `prism-${song.title.toLowerCase().replace(/\s+/g, "-")}.png`;
    a.click();
  }, [song]);

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" aria-hidden="true" />

      <audio
        ref={audioElRef}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onEnded={next}
        preload="metadata"
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        onChange={onFile}
        style={{ display: "none" }}
      />

      {/* Top bar */}
      <header className="topbar">
        <div className="brand">Prism</div>
        <div className="modes" role="group" aria-label="Visual mode">
          {MODES.map((m) => (
            <button
              key={m.id}
              className={`mode-btn ${mode === m.id ? "active" : ""}`}
              onClick={() => setMode(m.id)}
            >
              {m.name}
            </button>
          ))}
        </div>
        <div className="top-actions">
          <button
            className={`chip ${micOn ? "on" : ""}`}
            onClick={toggleMic}
            title="Use microphone"
          >
            Mic
          </button>
          <button className="chip" onClick={() => fileInputRef.current?.click()}>
            Upload
          </button>
          <button className="chip" onClick={savePNG} title="Save artwork">
            Save art
          </button>
        </div>
      </header>

      {/* Center album cover */}
      <div className="hero">
        <div
          className={`cover ${playing ? "spinning" : ""}`}
          style={{
            background: `linear-gradient(135deg, ${song.coverFrom}, ${song.coverTo})`,
          }}
        >
          {song.cover ? (
            <img className="cover-img" src={song.cover} alt={`${song.title} cover`} />
          ) : (
            <div className="cover-glyph">{song.title.charAt(0)}</div>
          )}
          <div className="cover-sheen" />
        </div>
        <div className="track">
          <div className="track-title">{song.title}</div>
          <div className="track-artist">{song.artist}</div>
        </div>
      </div>

      {/* Playlist panel */}
      {showList && (
        <div className="playlist">
          <div className="playlist-head">Songs</div>
          {SONGS.map((s, i) => (
            <button
              key={s.id}
              className={`plitem ${!custom && i === index ? "active" : ""}`}
              onClick={() => {
                goTo(i);
                setShowList(false);
              }}
            >
              <span
                className="pdot"
                style={{
                  background: `linear-gradient(135deg, ${s.coverFrom}, ${s.coverTo})`,
                }}
              />
              <span className="pmeta">
                <span className="ptitle">{s.title}</span>
                <span className="partist">{s.artist}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Bottom player bar */}
      <div className="player">
        <button
          className="list-btn"
          onClick={() => setShowList((v) => !v)}
          title="Song list"
        >
          <ListIcon />
        </button>

        <div className="controls">
          <button className="ctrl" onClick={prev} title="Previous">
            <PrevIcon />
          </button>
          <button className="ctrl play" onClick={togglePlay} title="Play/Pause">
            {playing ? <PauseIcon /> : <PlayIcon />}
          </button>
          <button className="ctrl" onClick={next} title="Next">
            <NextIcon />
          </button>
        </div>

        <div className="seek">
          <span className="time">{fmt(current)}</span>
          <input
            className="range"
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(current, duration || 0)}
            onChange={onSeek}
            disabled={micOn}
            style={progressStyle(current, duration)}
          />
          <span className="time">{micOn ? "LIVE" : fmt(duration)}</span>
        </div>

        <div className="volume">
          <VolIcon />
          <input
            className="range vol"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            style={progressStyle(volume, 1)}
          />
        </div>
      </div>
    </div>
  );
}

function progressStyle(value: number, max: number): React.CSSProperties {
  const pct = max > 0 ? (value / max) * 100 : 0;
  return {
    background: `linear-gradient(90deg, var(--accent) ${pct}%, rgba(255,255,255,0.16) ${pct}%)`,
  };
}

/* ---------- Icons ---------- */
const PlayIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
    <path d="M8 5v14l11-7z" />
  </svg>
);
const PauseIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
    <path d="M6 5h4v14H6zM14 5h4v14h-4z" />
  </svg>
);
const PrevIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M6 6h2v12H6zM20 6v12l-9-6z" />
  </svg>
);
const NextIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M16 6h2v12h-2zM4 6l9 6-9 6z" />
  </svg>
);
const VolIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" />
  </svg>
);
const ListIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
    <path d="M4 6h16v2H4zM4 11h16v2H4zM4 16h10v2H4z" />
  </svg>
);
