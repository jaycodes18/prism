# Sound for All

**Music, made visible.** A real-time synesthetic painting engine that turns
sound into an evolving generative artwork — so everyone, including people who
are deaf or hard of hearing, can experience the *shape* of sound.

Built for [Hack the Arts](https://hackthearts.devpost.com/) — "Create art that
couldn't exist without technology."

## What it does

Play a song, sing, or upload an audio file. Sound for All listens through the
Web Audio API and paints a living canvas in real time:

- **Pitch → color.** The dominant frequency is mapped onto the color wheel by
  pitch class, the way a synesthete might "see" a note.
- **Loudness → energy.** Louder passages spawn more particles and push them
  outward from the center.
- **Bass → slow, deep blooms. Treble → sharp, bright sparks.** The frequency
  spectrum shapes the brushwork.
- **Beats → radial bursts.** A lightweight onset detector fires accent sparks.
- **It accumulates.** The canvas is never fully cleared — trails build up so
  every song composes a unique, lasting painting you can save as a PNG.

## Why it couldn't exist without technology

There is no non-digital way to translate live audio, frame by frame, into a
responsive generative painting. The artwork *is* the computation: FFT analysis,
a flow-field particle system, and additive blending running at 60fps in the
browser.

## Run locally

```bash
npm install
npm run dev
```

Then open the printed local URL. Allow microphone access, or click **Upload a
song**.

## Build

```bash
npm run build
npm run preview
```

## Tech

- Vite + React + TypeScript
- Web Audio API (`AnalyserNode`, FFT) for feature extraction
- HTML5 Canvas 2D with additive (`lighter`) blending for the paint engine

## Controls

- **Mic / Upload** — choose a live sound source
- **Palettes** (top right) — Aurora, Ember, Spectrum, Ink
- **Clear** — start a fresh canvas
- **Save artwork** — download the current painting as a PNG

## Accessibility

The bass/mid/treble meters and the pitch readout give a persistent visual
description of the sound alongside the artwork, reinforcing the goal of making
music perceivable without hearing.

## Attribution

- All visuals and code are original and written during the build period.
- Any music used in the demo video is credited in the video description.
