<div align="center">
  <img src=".github/assets/banner.png" alt="ULTRON banner" width="100%" />
</div>

<h1 align="center">ULTRON</h1>

<p align="center"><b>A holographic orb with a voice assistant inside. Talk to it. Wave at it. It moves.</b></p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=20232A" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/three.js-WebGL-000000?logo=threedotjs&logoColor=white" alt="three.js" />
  <img src="https://img.shields.io/badge/MediaPipe-HandLandmarker-0097A7" alt="MediaPipe" />
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#how-it-works">How it works</a>
</p>

---

<p align="center"><img src="docs/screenshot.png" alt="ULTRON orb interface" width="90%" /></p>

A browser-only Ultron / Jarvis HUD. No server, no API keys, no install beyond `npm install`. Two personas share one engine and one orb.

| Persona | Colour | Attitude |
|---|---|---|
| **ULTRON** | Amber / orange | Short, sharp, cold |
| **JARVIS** | Blue | Formal, polite |

Say "switch to Jarvis" and the orb, HUD and reply set change colour with a flash.

## At a glance

| | |
|---|---|
| **Type** | Browser interface, no backend |
| **3D** | Three.js with bloom and a custom chromatic-aberration shader |
| **Voice** | Web Speech API in and out |
| **Input** | Mouse, keyboard, webcam hand tracking |

## Features

**Visuals**

- Orb from layered wireframe shells, a spiral inner core, hexagonal nodes, orbiting debris, dust and scan rings.
- Floating code-text sprites on the outer sphere and in the core.
- Bloom, chromatic aberration, colour grade, subtle flicker, film grain, scanlines and vignette.
- Performance presets tuned for low-end CPUs and integrated GPUs.

**Voice**

- Continuous speech recognition with auto-restart, so you do not press the mic for every sentence.
- Robotic text-to-speech; the persona sets pitch and rate.
- Pattern-based conversation: greetings, "what is your name", "who made you", "what do you want".
- Voice search: "search for …" repeats the query and waits for a yes before it opens a results tab, because browsers block pop-ups that do not come from a click.
- Voice also toggles gestures and switches persona.

**Hand tracking**

- MediaPipe `HandLandmarker` on the webcam, two hands, GPU with CPU fallback.
- Pinch detection with hysteresis, so the pinch does not flicker at the threshold.
- One pinched hand drags the orb. Two pinched hands spread or close to zoom.
- Landmark overlay on the camera preview.

## Controls

| Input | Action |
|---|---|
| Drag | Spin the orb |
| Scroll / pinch | Zoom |
| `G` | Toggle hand gestures |
| `R` | Reset the view |
| `+` / `-` | Zoom in / out |
| `M` | Start / stop the microphone |

Gesture: pinch thumb and index with one hand and move it to spin. Pinch with both hands, then spread or close to zoom.

Voice examples: "Ultron, how are you?" · "What is the weather in Delhi?" · "Enable gestures" · "Switch to Jarvis" · "Stop listening".

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) and allow camera and microphone access.

```bash
npm run build      # production build
npm start          # serve the build
```

## How it works

```text
webcam     ──► MediaPipe HandLandmarker ──► pinch + mode ──► rotate / zoom
microphone ──► SpeechRecognition ──► command parser ──► reply (speechSynthesis)
                                                  └──► search confirm ──► Google tab
mouse / keys ────────────────────────────────────────► orbit controls
```

| File | Job |
|---|---|
| `lib/orbScene.ts` | Scene, materials, animation loop and post-processing. Exposes `rotateBy`, `zoomBy`, `resetView`, `setColorScheme`, `dispose`. |
| `lib/handTracker.ts` | Camera stream and the landmarker. Turns pinches into `onRotate` / `onZoom` and reports hand count and mode. |
| `components/JarvisOrb.tsx` | HUD, voice loop, command table, persona switch, gesture toggle, glue. |
| `app/page.tsx` | Loads the orb on the client only. |
| `app/globals.css` | HUD layout, overlays and animations. |

## Browser notes

- Speech recognition works best in Chrome and Edge. Firefox support is limited.
- Camera and microphone need HTTPS or `localhost`.
- The hand model and WASM files come from a CDN, so the first gesture start needs a network.

## Project structure

```text
app/                 Next.js routes, layout, global CSS
components/          JarvisOrb — HUD and app shell
lib/                 orbScene (Three.js), handTracker (MediaPipe)
docs/                banner and screenshot
```

## Roadmap

- Swappable LLM backend for open-ended answers instead of pattern matching.
- Android control bridge (the original ULTRON scope).
- More gestures: swipe to switch persona, open palm to pause.

## License

MIT — see [LICENSE](LICENSE).
