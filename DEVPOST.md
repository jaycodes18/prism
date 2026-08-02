# Prism — Devpost submission

Copy/paste these fields into the Devpost submission form.

## Project name

Prism

## Tagline (elevator pitch)

See the music — Prism turns any song into a living, generative painting so
everyone, including deaf and hard-of-hearing people, can experience its shape.

## The theme it addresses

"Create art that couldn't exist without technology." Prism's artwork *is*
computation: real-time FFT analysis of live audio drives generative visuals that
cannot be produced by any non-digital medium.

## Inspiration

Music is one of our most universal art forms, yet it's completely inaccessible to
people who can't hear. We wanted to build a new artistic medium that translates
sound into something you can *see* — not a static picture, but a living painting
that breathes and evolves with the music in real time. The goal was to make the
emotion and texture of a song visible to everyone.

## What it does

Prism is a browser-based music player wrapped around a real-time audio
visualizer. You pick a track (or upload your own, or use your mic) and Prism
analyzes the audio live and paints an evolving artwork behind a transparent,
Spotify-style player.

- The palette is sampled from each track's album cover, so every song has its own
  look, and the UI re-tints to match.
- Every visual is driven by the live frequency spectrum, waveform, and a beat
  detector, so the motion follows the actual music.
- Five modes: Warp (hyperspace tunnel), Bloom (blooming light), Ribbons (3D
  twisting silk), Aurora (traveling light curtains), and Bubbles (iridescent
  morphing "metamorphic" glass blobs).
- You can save the current frame as a PNG artwork.

## How we built it

- Frontend: Vite + React + TypeScript.
- Audio: the Web Audio API's AnalyserNode gives us a real-time FFT and
  time-domain waveform. We extract loudness, bass/mid/treble energy, the dominant
  pitch, and run a lightweight onset detector for beats.
- Rendering: an HTML5 Canvas 2D engine draws each mode using additive blending,
  conic gradients (for the iridescent blobs), quadratic curves (for smooth
  ribbons and aurora), and a particle/flow system. Trails accumulate so each
  piece builds into a lasting painting.
- Theming: we sample the album cover with canvas getImageData to derive a
  two-color palette and a background tint that drive both the canvas and the UI.

## Challenges we ran into

- Making the visuals feel like they truly *react to the tune* rather than moving
  randomly — solved with temporal damping (fast attack, slow release) on the
  spectrum and a shared beat envelope.
- Getting an oil-slick, iridescent glass look in plain Canvas 2D — solved with
  clipped conic-gradient sheens plus radial sphere-shading, rim light, and
  specular highlights.
- Keeping everything at 60fps while layering glow effects.

## Accomplishments that we're proud of

- Five distinct, genuinely beautiful visual modes that all lock to the music.
- Cover-art color extraction that makes each song feel like its own world.
- An accessible reframing of listening as seeing.

## What we learned

- How to turn raw FFT data into expressive, musical motion.
- Canvas 2D can produce surprisingly rich, "3D" and iridescent effects with the
  right layering of gradients and blend modes.

## What's next for Prism

- More modes and user-tunable parameters.
- Recording a video of the artwork alongside the audio.
- Sharing saved artworks and letting listeners "collect" a song's visual.

## Built with

react, typescript, vite, web-audio-api, html5-canvas, javascript

## Try it out (links)

- Live demo: <add your deployed URL, e.g. Vercel>
- Source code: https://github.com/jaycodes18/prism
- Demo video: <add your YouTube/Vimeo link>

## Attribution (required)

- Demo music by SoundHelix (Tobias Rebmann), https://www.soundhelix.com/, free to
  use with attribution.
- Album cover images are original abstract art generated for this project.
- All code and visuals were created during the build period.
