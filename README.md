# Prism — see the music

**Prism turns sound into a living painting.** Press play and your music becomes
an evolving, generative artwork in real time — so everyone, including people who
are deaf or hard of hearing, can experience the *shape* of a song.

Built for [Hack the Arts](https://hackthearts.devpost.com/) — "Create art that
couldn't exist without technology."

![Prism](public/covers/cover1.png)

## What it does

Prism is a browser-based music player wrapped around a real-time audio
visualizer. Pick a track from the built-in playlist (or upload your own, or use
your microphone), and Prism analyzes the audio live with the Web Audio API and
paints the canvas behind a transparent, Spotify-style player.

- **The colors come from the cover art.** Each track's album cover is sampled at
  runtime; its palette drives the entire scene and UI accents, so every song
  looks unique.
- **The visuals track the tune.** Every mode is driven by the live frequency
  spectrum, waveform, and a beat detector — motion follows the music, not a
  random timer.
- **Five visual modes:**
  - **Warp** — a hyperspace tunnel of light streaks that surges on every beat.
  - **Bloom** — soft blooming flowers of light seeded by the active frequencies.
  - **Ribbons** — flowing 3D twisting silk ribbons that billow with the music.
  - **Aurora** — northern-lights curtains that travel sideways and react per band.
  - **Bubbles** — iridescent, morphing "metamorphic" glass blobs (inspired by
    Opera's live wallpapers) with an oil-slick rainbow sheen.
- **A full player** — play/pause, next/previous, a seek bar with time, volume,
  and a playlist panel.
- **Save artwork** exports the current canvas as a PNG.

## Why it couldn't exist without technology

There is no non-digital way to translate live audio, frame by frame, into a
responsive painting. The artwork *is* the computation: FFT analysis, a beat
detector, particle/flow systems, and additive-glow rendering running at 60fps in
the browser.

## Accessibility

Prism reframes listening as *seeing*. The visuals give a persistent, expressive
visual description of the music — pitch, loudness, rhythm, and texture — so the
experience of a song is available to people who can't hear it.

## Run locally

```bash
npm install
npm run dev
```

Open the printed local URL and press play.

## Build

```bash
npm run build
npm run preview
```

## Tech

- **Vite + React + TypeScript**
- **Web Audio API** (`AnalyserNode`, FFT + time-domain) for feature extraction
  and a lightweight onset/beat detector
- **HTML5 Canvas 2D** with additive (`lighter`) blending, conic gradients, and
  quadratic curves for the paint engine
- Runtime **cover-art color extraction** (canvas `getImageData`) for theming

### Project structure

```
src/
  App.tsx            # UI, player, render loop
  audio/AudioEngine  # Web Audio pipeline + feature extraction
  paint/PaintEngine  # the five visual modes
  paint/palettes     # mode config
  colorExtract.ts    # samples cover art into a palette
  songs.ts           # built-in playlist metadata
public/
  songs/             # bundled royalty-free tracks
  covers/            # generated album covers
```

## Controls

- **Playlist** (list icon) — choose a track
- **Play / Pause / Prev / Next**, **seek bar**, **volume**
- **Modes** (top) — Warp, Bloom, Ribbons, Aurora, Bubbles
- **Mic / Upload** — use your own sound source
- **Save art** — download the current painting as a PNG

## Attribution

- **Music:** demo tracks by [SoundHelix](https://www.soundhelix.com/) (Tobias
  Rebmann), free to use with attribution.
- **Album covers:** generated abstract art created for this project.
- All code and visuals are original, written during the build period.

## License

Released under the MIT License. See `LICENSE`.
