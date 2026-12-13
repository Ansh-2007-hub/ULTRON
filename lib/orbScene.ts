import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";

export type ColorScheme = "ultron" | "jarvis";

export interface OrbSceneApi {
  /** Rotate the camera around the orb by the given angles (radians). */
  rotateBy(deltaTheta: number, deltaPhi: number): void;
  /** Multiply the camera distance by `factor` (<1 zooms in, >1 zooms out). */
  zoomBy(factor: number): void;
  zoomIn(): void;
  zoomOut(): void;
  resetView(): void;
  /** Switch color scheme between "ultron" (orange) and "jarvis" (blue). */
  setColorScheme(scheme: ColorScheme): void;
  dispose(): void;
}

const HOME_POSITION = new THREE.Vector3(0, 0.5, 5.5);
const MIN_DISTANCE = 0.6;
const MAX_DISTANCE = 40;

// ─── Performance presets (tuned for i3-class CPUs + integrated GPU) ───
const SEG = 64; // default segment count for rings/meridians (was 120)
const CROSS_LINES = 8; // per-axis cross band lines (was 18)
const EQ_LINES = 8; // equator band lines (was 20)
const PANEL_COUNT = 12; // grid panels on sphere (was 30)
const SHELL2_ARCS = 8; // secondary shell partial arcs (was 16)
const SHELL2_MERID = 6; // secondary shell meridian arcs (was 12)
const INNER_SPIRALS = 4; // inner core spirals (was 8)
const INNER_SPIRAL_SEGS = 150; // segments per spiral (was 300)
const TEXT_OUTER = 180; // text sprites on outer sphere (was 1200)
const TEXT_INNER = 25; // text sprites on inner core (was 100)
const TEXT_AMBIENT = 60; // floating ambient text (was 400)
const DEBRIS_COUNT = 60; // orbiting debris (was 250)
const DUST_COUNT = 500; // dust particles (was 2000)
const HEX_COUNT = 8; // hexagonal nodes (was 15)

export function createOrbScene(container: HTMLElement): OrbSceneApi {
  const width = container.clientWidth;
  const height = container.clientHeight;

  // ——— SCENE ———
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 500);
  camera.position.copy(HOME_POSITION);

  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setSize(width, height);
  renderer.setPixelRatio(1); // lock to 1× for low-end GPU
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.8;
  container.appendChild(renderer.domElement);

  // ——— POST PROCESSING ———
  // Render bloom at half resolution to save GPU fill-rate
  const bloomRes = Math.min(width, height) * 0.5;
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(
    new THREE.Vector2(bloomRes, bloomRes),
    1.6, // strength (was 1.8)
    0.4, // radius
    0.2, // threshold
  );
  composer.addPass(bloom);

  // Chromatic aberration + color grade shader (kept lightweight)
  const chromaticShader = {
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uIntensity: { value: 0.003 },
      uColorGrade: { value: new THREE.Vector3(1.15, 0.85, 0.55) },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColorGrade;
      varying vec2 vUv;
      void main() {
        vec2 dir = vUv - vec2(0.5);
        float d = length(dir);
        float offset = uIntensity * d;
        float flicker = 1.0 + 0.02 * sin(uTime * 30.0) * sin(uTime * 7.3);
        vec4 cr = texture2D(tDiffuse, vUv + dir * offset);
        vec4 cg = texture2D(tDiffuse, vUv);
        vec4 cb = texture2D(tDiffuse, vUv - dir * offset * 0.5);
        gl_FragColor = vec4(cr.r, cg.g * 1.05, cb.b * 0.6, 1.0) * flicker;
        gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * uColorGrade, 0.3);
      }
    `,
  };
  const chromaticPass = new ShaderPass(chromaticShader);
  composer.addPass(chromaticPass);

  // Controls
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.04;
  controls.minDistance = MIN_DISTANCE;
  controls.maxDistance = MAX_DISTANCE;
  controls.zoomSpeed = 1.4;
  controls.enablePan = false;

  // ——— COLOR SCHEMES ———
  const COLOR_SCHEMES = {
    ultron: { bright: 0xffaa30, mid: 0xdd7700, dim: 0x884400, faint: 0x553300, hot: 0xffcc66, grade: [1.15, 0.85, 0.55] as [number, number, number] },
    jarvis: { bright: 0x33aaff, mid: 0x0077dd, dim: 0x004488, faint: 0x003355, hot: 0x66ccff, grade: [0.55, 0.85, 1.15] as [number, number, number] },
  };
  let currentScheme: ColorScheme = "ultron";
  let C_BRIGHT = COLOR_SCHEMES.ultron.bright;
  let C_MID = COLOR_SCHEMES.ultron.mid;
  let C_DIM = COLOR_SCHEMES.ultron.dim;
  let C_FAINT = COLOR_SCHEMES.ultron.faint;
  let C_HOT = COLOR_SCHEMES.ultron.hot;

  // ——— ORB ROOT ———
  const orbGroup = new THREE.Group();
  scene.add(orbGroup);

  // ——— SHARED MATERIALS (reduces draw calls) ———
  const sharedMats = {
    bright1: lineMat(C_BRIGHT, 0.85),
    bright2: lineMat(C_BRIGHT, 0.5),
    mid1: lineMat(C_MID, 0.6),
    mid2: lineMat(C_MID, 0.3),
    mid3: lineMat(C_MID, 0.15),
    dim1: lineMat(C_DIM, 0.25),
    dim2: lineMat(C_DIM, 0.15),
    faint1: lineMat(C_FAINT, 0.12),
    faint2: lineMat(C_FAINT, 0.08),
  };

  // Track all dynamically-colored materials by role for scheme switching
  const roleMats = { bright: [] as THREE.Material[], mid: [] as THREE.Material[], dim: [] as THREE.Material[], faint: [] as THREE.Material[], hot: [] as THREE.Material[] };

  function applyColors(bright: number, mid: number, dim: number, faint: number, hot: number, grade: number[]) {
    for (const m of roleMats.bright) (m as any).color.setHex(bright);
    for (const m of roleMats.mid) (m as any).color.setHex(mid);
    for (const m of roleMats.dim) (m as any).color.setHex(dim);
    for (const m of roleMats.faint) (m as any).color.setHex(faint);
    for (const m of roleMats.hot) (m as any).color.setHex(hot);
    chromaticPass.uniforms.uColorGrade.value.set(grade[0], grade[1], grade[2]);
  }

  // Register shared mats for color switching
  roleMats.bright.push(sharedMats.bright1, sharedMats.bright2);
  roleMats.mid.push(sharedMats.mid1, sharedMats.mid2, sharedMats.mid3);
  roleMats.dim.push(sharedMats.dim1, sharedMats.dim2);
  roleMats.faint.push(sharedMats.faint1, sharedMats.faint2);

  // ——— MATERIAL HELPERS ———
  function lineMat(color: number, opacity = 1) {
    return new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
  }

  // ——— UTILITY: Create ring at latitude ———
  function latRing(radius: number, lat: number, segs = SEG) {
    const r = radius * Math.cos(lat);
    const y = radius * Math.sin(lat);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      pts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  // ——— UTILITY: Create meridian ———
  function meridian(radius: number, lon: number, segs = SEG) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= segs; i++) {
      const lat = (i / segs) * Math.PI - Math.PI / 2;
      pts.push(
        new THREE.Vector3(
          radius * Math.cos(lat) * Math.cos(lon),
          radius * Math.sin(lat),
          radius * Math.cos(lat) * Math.sin(lon),
        ),
      );
    }
    return new THREE.BufferGeometry().setFromPoints(pts);
  }

  // ═══════════════════════════════════════════════
  // LAYER 1: OUTER SHELL — wireframe grid
  // ═══════════════════════════════════════════════
  const outerShell = new THREE.Group();
  const R1 = 2.0;

  // Latitude rings — only major ones
  for (let i = -8; i <= 8; i++) {
    const lat = (i / 8) * (Math.PI / 2) * 0.95;
    const isMajor = i % 2 === 0;
    outerShell.add(
      new THREE.Line(
        latRing(R1, lat),
        isMajor ? sharedMats.mid2 : sharedMats.faint1,
      ),
    );
  }

  // Meridians — reduced from 24 to 12
  for (let i = 0; i < 12; i++) {
    const lon = (i / 12) * Math.PI * 2;
    const isMajor = i % 3 === 0;
    outerShell.add(
      new THREE.Line(
        meridian(R1, lon),
        isMajor ? sharedMats.mid1 : sharedMats.faint1,
      ),
    );
  }

  // 4 bright cross meridians — reduced lines
  const CROSS_SPREAD = 0.25;
  for (let i = 0; i < 4; i++) {
    const lon = (i / 4) * Math.PI * 2;
    for (let j = 0; j < CROSS_LINES; j++) {
      const t = (j / (CROSS_LINES - 1)) * 2 - 1;
      const offset = (t * CROSS_SPREAD) / 2;
      const falloff = 1 - Math.abs(t) * 0.7;
      const opacity = 0.85 * falloff;
      const color = Math.abs(t) < 0.3 ? C_BRIGHT : C_MID;
      outerShell.add(
        new THREE.Line(meridian(R1, lon + offset, 80), lineMat(color, opacity)),
      );
    }
  }

  // Bright equator band — reduced lines
  const EQ_SPREAD = 0.35;
  for (let j = 0; j < EQ_LINES; j++) {
    const t = (j / (EQ_LINES - 1)) * 2 - 1;
    const offset = (t * EQ_SPREAD) / 2;
    const falloff = 1 - Math.abs(t) * 0.65;
    const opacity = 0.8 * falloff;
    const color = Math.abs(t) < 0.3 ? C_BRIGHT : C_MID;
    outerShell.add(
      new THREE.Line(latRing(R1, offset, 80), lineMat(color, opacity)),
    );
  }

  orbGroup.add(outerShell);

  // ═══════════════════════════════════════════════
  // LAYER 2: GRID PANELS on the sphere surface
  // ═══════════════════════════════════════════════
  const panelGroup = new THREE.Group();

  function createSpherePanel(
    latCenter: number,
    lonCenter: number,
    latSpan: number,
    lonSpan: number,
    radius: number,
    divisions = 3,
  ) {
    const group = new THREE.Group();
    const mat = sharedMats.dim1;
    const subDivs = divisions * 3; // reduced from divisions*4

    // horizontal lines
    for (let i = 0; i <= divisions; i++) {
      const lat = latCenter - latSpan / 2 + (i / divisions) * latSpan;
      const pts: THREE.Vector3[] = [];
      for (let j = 0; j <= subDivs; j++) {
        const lon = lonCenter - lonSpan / 2 + (j / subDivs) * lonSpan;
        pts.push(
          new THREE.Vector3(
            radius * Math.cos(lat) * Math.cos(lon),
            radius * Math.sin(lat),
            radius * Math.cos(lat) * Math.sin(lon),
          ),
        );
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
    }

    // vertical lines
    for (let j = 0; j <= divisions; j++) {
      const lon = lonCenter - lonSpan / 2 + (j / divisions) * lonSpan;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= subDivs; i++) {
        const lat = latCenter - latSpan / 2 + (i / subDivs) * latSpan;
        pts.push(
          new THREE.Vector3(
            radius * Math.cos(lat) * Math.cos(lon),
            radius * Math.sin(lat),
            radius * Math.cos(lat) * Math.sin(lon),
          ),
        );
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat));
    }

    return group;
  }

  // Scatter panels across the sphere — reduced from 30
  for (let i = 0; i < PANEL_COUNT; i++) {
    const lat = (Math.random() - 0.5) * Math.PI * 0.8;
    const lon = Math.random() * Math.PI * 2;
    const size = 0.15 + Math.random() * 0.25;
    const panel = createSpherePanel(
      lat,
      lon,
      size,
      size,
      R1 + 0.01,
      2 + Math.floor(Math.random() * 2), // reduced divisions
    );
    panelGroup.add(panel);
  }
  orbGroup.add(panelGroup);

  // ═══════════════════════════════════════════════
  // LAYER 3: SECONDARY SHELL — offset, partial arcs
  // ═══════════════════════════════════════════════
  const shell2 = new THREE.Group();
  const R2 = 2.12;

  // Partial arcs at random latitudes
  for (let i = 0; i < SHELL2_ARCS; i++) {
    const lat = (Math.random() - 0.5) * Math.PI * 0.85;
    const startLon = Math.random() * Math.PI * 2;
    const arcLen = 0.3 + Math.random() * 1.2;
    const pts: THREE.Vector3[] = [];
    const segs = 30; // reduced from 60
    const r = R2 * Math.cos(lat);
    const y = R2 * Math.sin(lat);
    for (let j = 0; j <= segs; j++) {
      const a = startLon + (j / segs) * arcLen;
      pts.push(new THREE.Vector3(r * Math.cos(a), y, r * Math.sin(a)));
    }
    const sm = lineMat(C_MID, 0.2 + Math.random() * 0.3);
    roleMats.mid.push(sm);
    shell2.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        sm,
      ),
    );
  }

  // Partial meridian arcs
  for (let i = 0; i < SHELL2_MERID; i++) {
    const lon = Math.random() * Math.PI * 2;
    const startLat = (Math.random() - 0.5) * Math.PI * 0.8;
    const arcLen = 0.3 + Math.random() * 0.8;
    const pts: THREE.Vector3[] = [];
    const segs = 20; // reduced from 40
    for (let j = 0; j <= segs; j++) {
      const lat = startLat + (j / segs) * arcLen;
      pts.push(
        new THREE.Vector3(
          R2 * Math.cos(lat) * Math.cos(lon),
          R2 * Math.sin(lat),
          R2 * Math.cos(lat) * Math.sin(lon),
        ),
      );
    }
    const dm = lineMat(C_DIM, 0.15 + Math.random() * 0.2);
    roleMats.dim.push(dm);
    shell2.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        dm,
      ),
    );
  }
  orbGroup.add(shell2);

  // ═══════════════════════════════════════════════
  // LAYER 4: INNER CORE — spiral geodesic
  // ═══════════════════════════════════════════════
  const innerCore = new THREE.Group();
  const R3 = 0.9;

  // Spirals — reduced count and segment density
  for (let s = 0; s < INNER_SPIRALS; s++) {
    const pts: THREE.Vector3[] = [];
    const turns = 3 + Math.random() * 2;
    const segs = INNER_SPIRAL_SEGS;
    const phase = (s / INNER_SPIRALS) * Math.PI * 2;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const lat = t * Math.PI - Math.PI / 2;
      const lon = t * turns * Math.PI * 2 + phase;
      pts.push(
        new THREE.Vector3(
          R3 * Math.cos(lat) * Math.cos(lon),
          R3 * Math.sin(lat),
          R3 * Math.cos(lat) * Math.sin(lon),
        ),
      );
    }
    const sm2 = lineMat(C_BRIGHT, 0.3 + Math.random() * 0.2);
    roleMats.bright.push(sm2);
    innerCore.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        sm2,
      ),
    );
  }

  // Inner latitude rings — reduced
  for (let i = -4; i <= 4; i++) {
    const lat = (i / 4) * (Math.PI / 2) * 0.9;
    innerCore.add(new THREE.Line(latRing(R3, lat, 40), sharedMats.dim2));
  }

  // Inner meridians — reduced
  for (let i = 0; i < 6; i++) {
    const lon = (i / 6) * Math.PI * 2;
    innerCore.add(new THREE.Line(meridian(R3, lon, 40), sharedMats.dim2));
  }

  orbGroup.add(innerCore);

  // ═══════════════════════════════════════════════
  // LAYER 5: INNERMOST CORE — bright hot center
  // ═══════════════════════════════════════════════
  const coreR = 0.25;

  // Icosahedron wireframe core
  const icoGeo = new THREE.IcosahedronGeometry(coreR, 1);
  const icoEdges = new THREE.EdgesGeometry(icoGeo);
  const icoWireMat = lineMat(C_HOT, 0.9);
  roleMats.hot.push(icoWireMat);
  const icoWire = new THREE.LineSegments(icoEdges, icoWireMat);
  orbGroup.add(icoWire);

  // Glowing center sphere
  const coreSphereMat = new THREE.MeshBasicMaterial({
    color: C_HOT,
    transparent: true,
    opacity: 0.15,
    blending: THREE.AdditiveBlending,
  });
  const coreSphere = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), coreSphereMat);
  orbGroup.add(coreSphere);

  // Larger faint glow
  const glowSphereMat = new THREE.MeshBasicMaterial({
    color: C_MID,
    transparent: true,
    opacity: 0.04,
    blending: THREE.AdditiveBlending,
  });
  const glowSphere = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 12), glowSphereMat);
  orbGroup.add(glowSphere);

  // Track core materials for color switching
  roleMats.hot.push(coreSphereMat);
  roleMats.mid.push(glowSphereMat);

  // ═══════════════════════════════════════════════
  // CODE TEXT — reduced density
  // ═══════════════════════════════════════════════
  const codeSnippets = [
    "sys.init()", "0xFF3A", "malloc()", ">> SCAN", "void*", "ACK",
    "SYNC OK", "ptr_ref", "exec()", "hash256", "::bind", "core.0",
    "01101001", "10110100", ">>> RDY", "HEAP 4K", "TCP/SYN",
    "mutex.lk", "IRQ 0x7", "DMA xfer", "REG EAX", "FAULT 0",
    "kernel.d", "pipe |>", "chmod +x", "fork()", "SIGTERM",
    "eth0: UP", "AES-256", "RSA 4096", "TLS 1.3", "HTTP/2",
  ];

  interface SpriteDrift {
    phi: number;
    theta: number;
    r: number;
    speed: number;
  }

  // Shared small canvas texture per snippet to avoid 1700 unique textures
  const snippetTextures = new Map<string, THREE.CanvasTexture>();
  for (const text of codeSnippets) {
    const c = document.createElement("canvas");
    c.width = 128; // reduced from 256
    c.height = 16; // reduced from 32
    const ctx = c.getContext("2d")!;
    ctx.font = "bold 12px Courier New"; // slightly smaller font
    const alpha = 0.35 + Math.random() * 0.55;
    ctx.fillStyle = `rgba(255, ${(130 + Math.random() * 80) | 0}, ${(20 + Math.random() * 30) | 0}, ${alpha})`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 8);
    const tex = new THREE.CanvasTexture(c);
    tex.minFilter = THREE.LinearFilter;
    snippetTextures.set(text, tex);
  }

  function makeTextSprite(text: string, size = 0.08) {
    const tex = snippetTextures.get(text) ?? snippetTextures.values().next().value!;
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    s.scale.set(size * 5, size * 0.7, 1);
    return s;
  }

  function scatterText(count: number, sizeFn: () => number, rFn: () => number, speedScale: [number, number]) {
    const group = new THREE.Group();
    for (let i = 0; i < count; i++) {
      const sp = makeTextSprite(
        codeSnippets[Math.floor(Math.random() * codeSnippets.length)],
        sizeFn(),
      );
      const phi = Math.acos(2 * Math.random() - 1);
      const theta = Math.random() * Math.PI * 2;
      const r = rFn();
      sp.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta),
      );
      sp.userData = {
        phi,
        theta,
        r,
        speed:
          (speedScale[0] + Math.random() * speedScale[1]) *
          (Math.random() > 0.5 ? 1 : -1),
      } satisfies SpriteDrift;
      group.add(sp);
    }
    return group;
  }

  // On outer sphere
  const textOuter = scatterText(
    TEXT_OUTER,
    () => 0.04 + Math.random() * 0.04,
    () => R1 + 0.03 + Math.random() * 0.08,
    [0.0002, 0.0008],
  );
  orbGroup.add(textOuter);

  // On inner core
  const textInner = scatterText(
    TEXT_INNER,
    () => 0.03 + Math.random() * 0.03,
    () => R3 + 0.02,
    [0.0005, 0.001],
  );
  orbGroup.add(textInner);

  // Floating ambient text
  const textAmbient = scatterText(
    TEXT_AMBIENT,
    () => 0.03,
    () => R3 + 0.2 + Math.random() * (R1 - R3 - 0.3),
    [0.0003, 0.0006],
  );
  orbGroup.add(textAmbient);

  // ═══════════════════════════════════════════════
  // ORBITING DEBRIS / ROCKS — reduced count
  // ═══════════════════════════════════════════════
  const debrisGeos = [
    new THREE.IcosahedronGeometry(0.012, 0),
    new THREE.IcosahedronGeometry(0.02, 0),
    new THREE.IcosahedronGeometry(0.03, 0), // detail 0 instead of 1
    new THREE.IcosahedronGeometry(0.008, 0),
    new THREE.TetrahedronGeometry(0.015, 0),
    new THREE.OctahedronGeometry(0.018, 0),
  ];

  // Reuse materials to reduce draw calls
  const debrisMatBright = new THREE.MeshBasicMaterial({
    color: C_BRIGHT,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
  });
  const debrisMatMid = new THREE.MeshBasicMaterial({
    color: C_MID,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
  });
  // Track debris materials for color switching
  roleMats.bright.push(debrisMatBright);
  roleMats.mid.push(debrisMatMid);

  interface DebrisOrbit {
    orbitR: number;
    speed: number;
    tiltX: number;
    tiltZ: number;
    phase: number;
  }
  const debris: THREE.Mesh[] = [];
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const geo = debrisGeos[Math.floor(Math.random() * debrisGeos.length)];
    const mat = Math.random() > 0.7 ? debrisMatBright : debrisMatMid;
    const mesh = new THREE.Mesh(geo, mat);
    const orbitR = 1.2 + Math.random() * 4.0;
    const speed = (0.08 + Math.random() * 0.6) * (Math.random() > 0.5 ? 1 : -1);
    const tiltX = (Math.random() - 0.5) * Math.PI * 0.9;
    const tiltZ = (Math.random() - 0.5) * Math.PI * 0.5;
    const phase = Math.random() * Math.PI * 2;
    mesh.userData = { orbitR, speed, tiltX, tiltZ, phase } satisfies DebrisOrbit;
    debris.push(mesh);
    orbGroup.add(mesh);

    // ~10% get a faint trailing line
    if (Math.random() > 0.9) {
      const trailPts: THREE.Vector3[] = [];
      for (let j = 0; j <= 8; j++) {
        const a = -(j / 8) * 0.3;
        trailPts.push(
          new THREE.Vector3(
            orbitR * Math.cos(a + phase),
            orbitR * 0.08 * Math.sin(a * 3),
            orbitR * Math.sin(a + phase),
          ),
        );
      }
      const trailMat = lineMat(C_FAINT, 0.08);
      roleMats.faint.push(trailMat);
      const trail = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(trailPts),
        trailMat,
      );
      mesh.add(trail);
    }
  }

  // ═══════════════════════════════════════════════
  // DUST PARTICLES — reduced count
  // ═══════════════════════════════════════════════
  const dustPos = new Float32Array(DUST_COUNT * 3);

  for (let i = 0; i < DUST_COUNT; i++) {
    const rr = 0.5 + Math.pow(Math.random(), 0.6) * 7;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    dustPos[i * 3] = rr * Math.sin(phi) * Math.cos(theta);
    dustPos[i * 3 + 1] = rr * Math.cos(phi);
    dustPos[i * 3 + 2] = rr * Math.sin(phi) * Math.sin(theta);
  }

  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.Float32BufferAttribute(dustPos, 3));

  // Soft dot texture
  const dotC = document.createElement("canvas");
  dotC.width = dotC.height = 32; // reduced from 64
  const dCtx = dotC.getContext("2d")!;
  const g = dCtx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, "rgba(255,170,48,1)");
  g.addColorStop(0.2, "rgba(255,120,20,0.6)");
  g.addColorStop(0.5, "rgba(200,80,0,0.15)");
  g.addColorStop(1, "rgba(100,40,0,0)");
  dCtx.fillStyle = g;
  dCtx.fillRect(0, 0, 32, 32);

  const dustMat = new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(dotC),
    size: 0.04,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    sizeAttenuation: true,
    color: C_BRIGHT,
  });
  roleMats.bright.push(dustMat);
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  orbGroup.add(dustPoints);

  // ═══════════════════════════════════════════════
  // SCANNING RINGS
  // ═══════════════════════════════════════════════
  function makeScanRing(radius: number, thickness = 0.015) {
    const geo = new THREE.RingGeometry(radius - thickness, radius + thickness, 64); // reduced from 120
    const mat = new THREE.MeshBasicMaterial({
      color: C_BRIGHT,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    roleMats.bright.push(mat);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }

  const scanRing1 = makeScanRing(R1, 0.01);
  const scanRing2 = makeScanRing(R1 * 0.7, 0.008);
  orbGroup.add(scanRing1, scanRing2);

  // ═══════════════════════════════════════════════
  // HEXAGONAL NODES — small tech details
  // ═══════════════════════════════════════════════
  for (let i = 0; i < HEX_COUNT; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;
    const r = R1 + 0.02;
    const hexGeo = new THREE.CircleGeometry(0.03 + Math.random() * 0.02, 6);
    const hexEdges = new THREE.EdgesGeometry(hexGeo);
    const hexMat = lineMat(C_MID, 0.5);
    roleMats.mid.push(hexMat);
    const hex = new THREE.LineSegments(hexEdges, hexMat);
    hex.position.set(
      r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    hex.lookAt(0, 0, 0);
    outerShell.add(hex);
  }

  // ═══════════════════════════════════════════════
  // GESTURE / PROGRAMMATIC CAMERA CONTROL
  // ═══════════════════════════════════════════════
  const sphericalScratch = new THREE.Spherical();
  const offsetScratch = new THREE.Vector3();

  function rotateBy(deltaTheta: number, deltaPhi: number) {
    offsetScratch.copy(camera.position).sub(controls.target);
    sphericalScratch.setFromVector3(offsetScratch);
    sphericalScratch.theta -= deltaTheta;
    sphericalScratch.phi = THREE.MathUtils.clamp(
      sphericalScratch.phi - deltaPhi,
      0.05,
      Math.PI - 0.05,
    );
    sphericalScratch.makeSafe();
    offsetScratch.setFromSpherical(sphericalScratch);
    camera.position.copy(controls.target).add(offsetScratch);
    camera.lookAt(controls.target);
  }

  function zoomBy(factor: number) {
    offsetScratch.copy(camera.position).sub(controls.target);
    const dist = THREE.MathUtils.clamp(
      offsetScratch.length() * factor,
      MIN_DISTANCE,
      MAX_DISTANCE,
    );
    offsetScratch.setLength(dist);
    camera.position.copy(controls.target).add(offsetScratch);
  }

  function resetView() {
    camera.position.copy(HOME_POSITION);
    controls.target.set(0, 0, 0);
    camera.lookAt(controls.target);
    controls.update();
  }

  // ═══════════════════════════════════════════════
  // ANIMATION
  // ═══════════════════════════════════════════════
  const clock = new THREE.Clock();
  let flickerTimer = 0;
  let rafId = 0;
  let disposed = false;
  let prevTime = -1; // sentinel: first frame uses dt=0

  // ─── Dramatic color transition state ───
  let transElapsed = 0;
  const transDuration = 2.5;
  let transActive = false;
  let bloomSpike = 0;
  const fromColors = { bright: 0xffaa30, mid: 0xdd7700, dim: 0x884400, faint: 0x553300, hot: 0xffcc66, grade: [1.15, 0.85, 0.55] };
  const toColors = { bright: 0xffaa30, mid: 0xdd7700, dim: 0x884400, faint: 0x553300, hot: 0xffcc66, grade: [1.15, 0.85, 0.55] };

  function lerpVal(a: number, b: number, t: number) { return a + (b - a) * t; }
  function lerpHex(a: number, b: number, t: number) {
    const ar = (a >> 16) & 0xff, ag = (a >> 8) & 0xff, ab = a & 0xff;
    const br = (b >> 16) & 0xff, bg = (b >> 8) & 0xff, bb = b & 0xff;
    const r = Math.round(lerpVal(ar, br, t));
    const g = Math.round(lerpVal(ag, bg, t));
    const bl = Math.round(lerpVal(ab, bb, t));
    return (r << 16) | (g << 8) | bl;
  }  function animate() {
    if (disposed) return;
    rafId = requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    const dt = prevTime < 0 ? 0 : Math.min(t - prevTime, 0.1);
    prevTime = t;

    // ─── Dramatic color transition interpolation ───
    if (transActive) {
      transElapsed += dt;
      const raw = Math.min(1, transElapsed / transDuration);
      // Ease in-out cubic for smooth dramatic feel
      const ease = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      const cb = lerpHex(fromColors.bright, toColors.bright, ease);
      const cm = lerpHex(fromColors.mid, toColors.mid, ease);
      const cd = lerpHex(fromColors.dim, toColors.dim, ease);
      const cf = lerpHex(fromColors.faint, toColors.faint, ease);
      const ch = lerpHex(fromColors.hot, toColors.hot, ease);
      const cg = fromColors.grade.map((v, i) => lerpVal(v, toColors.grade[i], ease));
      applyColors(cb, cm, cd, cf, ch, cg);
      if (raw >= 1) {
        transActive = false;
        transElapsed = 0;
      }
    }

    // Bloom spike decay (dramatic flash on color change)
    if (bloomSpike > 0.01) {
      bloomSpike *= Math.pow(0.05, dt); // fast exponential decay
      bloom.strength = 1.6 + bloomSpike;
      // Core pulse during transition
      const transPulse = bloomSpike * 0.8;
      coreSphere.scale.setScalar(1 + transPulse);
      coreSphereMat.opacity = Math.min(0.8, 0.15 + transPulse * 0.3);
      glowSphere.scale.setScalar(1 + transPulse * 0.6);
      glowSphereMat.opacity = Math.min(0.3, 0.04 + transPulse * 0.15);
      icoWire.scale.setScalar(1 + transPulse * 0.5);
    } else {
      bloomSpike = 0;
      bloom.strength = 1.6;
    }

    // Outer shell rotation
    outerShell.rotation.y += 0.0015;
    outerShell.rotation.x = Math.sin(t * 0.08) * 0.05;

    // Panel group
    panelGroup.rotation.y += 0.0018;
    panelGroup.rotation.x = Math.sin(t * 0.08 + 0.5) * 0.04;

    // Secondary shell
    shell2.rotation.y -= 0.001;
    shell2.rotation.z = Math.sin(t * 0.12) * 0.03;

    // Inner core
    innerCore.rotation.y -= 0.005;
    innerCore.rotation.z += 0.002;
    innerCore.rotation.x = Math.cos(t * 0.1) * 0.08;

    // Innermost wireframe
    icoWire.rotation.x += 0.008;
    icoWire.rotation.y += 0.012;

    // Core pulse
    const wave1 = Math.sin(t * 1.2);
    const wave3 = Math.pow(Math.max(0, Math.sin(t * 0.4)), 5);
    const wave4 = Math.pow(Math.max(0, Math.sin(t * 0.7 + 2)), 8);
    const fadeOut = Math.pow(Math.max(0, Math.sin(t * 0.25)), 3);
    const surge = wave3 * 1.5 + wave4 * 2.0;
    const coreScale = 1 + surge + Math.sin(t * 5) * 0.05;
    coreSphere.scale.setScalar(coreScale);
    const coreOpacity = Math.max(
      0,
      (0.25 + wave1 * 0.1 + surge * 0.3) * (1 - fadeOut * 0.8),
    );
    coreSphereMat.opacity = Math.min(0.8, coreOpacity);
    glowSphere.scale.setScalar(1 + surge * 0.8);
    glowSphereMat.opacity = Math.max(0, (0.06 + surge * 0.12) * (1 - fadeOut * 0.85));
    icoWire.scale.setScalar(1 + surge * 0.6);
    icoWireMat.opacity = Math.min(1, 0.5 + surge * 0.4);

    // Debris orbits
    debris.forEach((d) => {
      const u = d.userData as DebrisOrbit;
      const a = t * u.speed + u.phase;
      d.position.set(
        u.orbitR * Math.cos(a) * Math.cos(u.tiltX),
        u.orbitR * Math.sin(u.tiltX) * Math.sin(a * 0.8) + Math.sin(a * 0.3 + u.tiltZ) * 0.2,
        u.orbitR * Math.sin(a) * Math.cos(u.tiltZ),
      );
      d.rotation.x += 0.015;
      d.rotation.z += 0.01;
    });

    // Text drift — batch by group
    const driftGroups: [THREE.Group, number][] = [
      [textOuter, 1],
      [textInner, 2],
      [textAmbient, 1.2],
    ];
    for (const [group, mult] of driftGroups) {
      group.children.forEach((sp) => {
        const u = sp.userData as SpriteDrift;
        u.theta += u.speed * mult;
        sp.position.set(
          u.r * Math.sin(u.phi) * Math.cos(u.theta),
          u.r * Math.cos(u.phi),
          u.r * Math.sin(u.phi) * Math.sin(u.theta),
        );
      });
    }

    // Scan rings sweeping
    const scanY1 = Math.sin(t * 0.4) * R1;
    scanRing1.position.y = scanY1;
    const scanS1 = Math.sqrt(Math.max(0, R1 * R1 - scanY1 * scanY1)) / R1;
    scanRing1.scale.set(scanS1, scanS1, 1);
    (scanRing1.material as THREE.MeshBasicMaterial).opacity = 0.2 * scanS1;

    const scanY2 = Math.sin(t * 0.6 + 2) * R3;
    scanRing2.position.y = scanY2;
    const scanS2 = Math.sqrt(Math.max(0, R3 * R3 - scanY2 * scanY2)) / R3;
    scanRing2.scale.set(scanS2, scanS2, 1);
    (scanRing2.material as THREE.MeshBasicMaterial).opacity = 0.15 * scanS2;

    // Dust rotation
    dustPoints.rotation.y += 0.0002;

    // Random panel flicker — less frequent
    flickerTimer += 0.016;
    if (flickerTimer > 0.15) {
      flickerTimer = 0;
      panelGroup.children.forEach((p) => {
        if (Math.random() > 0.97) {
          p.visible = !p.visible;
        }
      });
    }

    // Bloom pulse — reduced amplitude
    bloom.strength = 1.4 + Math.sin(t * 0.8) * 0.2;

    // Update chromatic aberration time
    chromaticPass.uniforms.uTime.value = t;

    controls.update();
    composer.render();
  }

  animate();

  // ——— RESIZE ———
  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
  }
  window.addEventListener("resize", onResize);

  // ——— CLEANUP ———
  function dispose() {
    disposed = true;
    cancelAnimationFrame(rafId);
    window.removeEventListener("resize", onResize);
    controls.dispose();
    scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        if (!mat) continue;
        const anyMat = mat as THREE.Material & { map?: THREE.Texture };
        anyMat.map?.dispose();
        mat.dispose();
      }
    });
    composer.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  }

  function setColorScheme(scheme: ColorScheme) {
    if (scheme === currentScheme && !transActive) return;
    currentScheme = scheme;
    const s = COLOR_SCHEMES[scheme];
    // Snapshot current colors as starting point
    fromColors.bright = lerpHex(fromColors.bright, toColors.bright, Math.min(1, transElapsed / transDuration));
    fromColors.mid = lerpHex(fromColors.mid, toColors.mid, Math.min(1, transElapsed / transDuration));
    fromColors.dim = lerpHex(fromColors.dim, toColors.dim, Math.min(1, transElapsed / transDuration));
    fromColors.faint = lerpHex(fromColors.faint, toColors.faint, Math.min(1, transElapsed / transDuration));
    fromColors.hot = lerpHex(fromColors.hot, toColors.hot, Math.min(1, transElapsed / transDuration));
    toColors.bright = s.bright;
    toColors.mid = s.mid;
    toColors.dim = s.dim;
    toColors.faint = s.faint;
    toColors.hot = s.hot;
    toColors.grade = [...s.grade];
    transElapsed = 0;
    transActive = true;
    bloomSpike = 3.0; // dramatic bloom burst
  }

  return {
    rotateBy,
    zoomBy,
    zoomIn: () => zoomBy(0.65),
    zoomOut: () => zoomBy(1.55),
    resetView,
    setColorScheme,
    dispose,
  };
}
