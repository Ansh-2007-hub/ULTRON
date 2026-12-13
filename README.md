# ULTRON

A holographic orb interface with a voice assistant inside it. Talk to it. Wave your hand at the webcam and it spins. Say "switch to Jarvis" and the whole UI turns blue.

![ULTRON orb](docs/screenshot.png)

**Live idea in one line:** a browser-only Ultron/Jarvis HUD — no server, no API keys, no install beyond `npm install`.

---

## What this project is

This repo is the **interface** part of ULTRON: a full-screen 3D orb, a HUD overlay, a voice loop with speech recognition and speech synthesis, and webcam hand tracking that drives the camera.

Two personas share one engine:

| Persona | Colour | Voice | Attitude |
| --- | --- | --- | --- |
| **ULTRON** | Amber / orange | Low pitch, slow rate | Short, sharp, cold |
| **JARVIS** | Blue | Low pitch, slow rate | Formal, polite |

Switching persona changes the orb's colour scheme, the HUD text and the reply set, with a colour flash over the screen.

## Features

**Visuals**
- 3D orb built from layered wireframe shells, a spiral inner core, hexagonal nodes, orbiting debris, dust particles and scan rings.
- Floating code-text sprites on the outer sphere and in the core.
- Post-processing: bloom, plus a custom chromatic-aberration and colour-grade shader with a subtle flicker.
- Film grain, scanlines and vignette overlays for the HUD look.
- Performance presets tuned for low-end CPUs and integrated GPUs (half-resolution bloom, 1× pixel ratio, reduced segment counts).

**Voice**
- Continuous speech recognition with auto-restart, so you do not press the mic for every sentence.
- Robotic text-to-speech replies; the persona sets the pitch and rate.
- Pattern-based conversation: greetings, "what is your name", "who made you", "what do you want", and more.
- Search by voice: say "search for …", "look up …", "what is …" or just a topic. It repeats the query and waits for a yes/no before it opens a Google results tab, because browsers block pop-ups that do not come from a click.
- Voice can also turn hand gestures on or off and switch persona.

**Hand tracking**
- MediaPipe `HandLandmarker` on the webcam feed, two hands at a time, GPU delegate with CPU fallback.
- Pinch detection with hysteresis, so the pinch does not flicker at the threshold.
- One pinched hand drags the orb; two pinched hands spread or close to zoom.
- Landmark overlay on the camera preview so you can see what the model sees.

**Input**
- Orbit controls: drag to spin, scroll or pinch to zoom.
- Keyboard: `G` gestures, `R` reset view, `+` / `-` zoom.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) + React 19 |
| Language | TypeScript |
| 3D | Three.js (scene, post-processing, OrbitControls) |
| Hand tracking | `@mediapipe/tasks-vision` (HandLandmarker, WASM + GPU) |
| Voice in | Web Speech API — `SpeechRecognition` / `webkitSpeechRecognition` |
| Voice out | Web Speech API — `speechSynthesis` |
| Styling | Plain CSS (`app/globals.css`) |

No backend. No database. No third-party AI API keys. Everything runs in the browser, and the model files load from public CDNs at runtime.

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Allow camera and microphone access when the browser asks.

Production build:

```bash
npm run build
npm start
```

## Controls

### Mouse / touch

| Input | Action |
| --- | --- |
| Drag | Spin the orb |
| Scroll / pinch | Zoom in and out |

### Hand gestures (webcam)

Click the gesture button (or press `G`) and allow camera access, then:

| Gesture | Action |
| --- | --- |
| Pinch (thumb + index) with one hand and move it | Spin the orb |
| Pinch with both hands, then spread apart or bring together | Zoom in and out |

### Keyboard

| Key | Action |
| --- | --- |
| `G` | Toggle hand gestures |
| `R` | Reset the view |
| `+` / `-` | Zoom in and out |
| `M` | Start / stop the microphone |

### Voice examples

- "Ultron, how are you?"
- "What is the weather in Delhi?" → it repeats the query, you say "yes", it opens the search.
- "Enable gestures" / "Disable gestures"
- "Switch to Jarvis" / "Change to Ultron"
- "Close" / "Stop listening"

## How it works

```text
webcam ──▶ MediaPipe HandLandmarker ──▶ pinch + hand mode ──▶ camera rotate / zoom
microphone ──▶ SpeechRecognition ──▶ command parser ──▶ reply (speechSynthesis)
                                                     └──▶ search confirm ──▶ Google tab
user input (mouse / keys) ───────────────────────────▶ orbit controls
```

| File | Job |
| --- | --- |
| `lib/orbScene.ts` | Builds the Three.js scene, materials, animation loop and post-processing stack. Exposes `rotateBy`, `zoomBy`, `resetView`, `setColorScheme`, `dispose`. |
| `lib/handTracker.ts` | Owns the camera stream and the MediaPipe landmarker. Converts pinches into `onRotate` / `onZoom` callbacks and reports hand count plus mode. |
| `components/JarvisOrb.tsx` | HUD, voice loop, command table, persona switching, gesture toggle, and the glue between the scene, the tracker and the user. |
| `app/page.tsx` | Loads the orb client-side only (the scene needs `window`). |
| `app/globals.css` | HUD layout, overlays and HUD animation styles. |

## Browser notes

- Speech recognition works best in Chrome and Edge. Firefox has limited support.
- Camera and microphone need HTTPS or `localhost`.
- The hand model and WASM files come from a CDN, so the first gesture start needs a network connection.

## Project structure

```text
app/                 Next.js routes, layout, global CSS
components/          JarvisOrb — HUD and app shell
lib/                 orbScene (Three.js), handTracker (MediaPipe)
docs/                screenshots
```

## Roadmap

- Swappable LLM backend for open-ended answers instead of pattern matching.
- Android control bridge (the original ULTRON scope).
- More gestures: swipe to switch persona, open palm to pause.

## License

MIT — see [LICENSE](LICENSE).
