/* three.js scenes for the Age of Empires IV pages, after the game's own look: deep navy, gold metal and the civilizations' cloth banners.
   - Atlas: the overview hero. An armillary globe with a one-colour world map and every civilization's flag planted at
     its historical seat, ringed by the four age numerals. Drag to turn it, click a flag to open that civilization.
   - Tapestry: one civilization's flag hanging from a gold rod, for its page.
   - Clash: two tapestries facing each other in player colours, for the Matchup Advisor.
   Every scene caps the pixel ratio, pauses off screen and in hidden tabs, and draws one still frame when the device
   asks for reduced motion. Without WebGL the pages show flat images instead. */
import * as THREE from 'three';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
// The world's coastlines (Natural Earth, public domain), bundled from npm: about 55 KB.
import land110 from 'world-atlas/land-110m.json';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const loader = new THREE.TextureLoader();
const textures = new Map<string, THREE.Texture>();
function texture(url: string, renderer: THREE.WebGLRenderer) {
  let t = textures.get(url);
  if (!t) {
    t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    textures.set(url, t);
  }
  return t;
}

/* ---------- cloth: a flag on a pole, or a tapestry hanging from its top edge ---------- */

const W = 1.6, H = 0.9; // the game's flags are 16:9
const poleCloth = new THREE.PlaneGeometry(W, H, 36, 22).translate(W / 2, -H / 2, 0); // x = 0 at the pole, y = 0 at the top
const hangCloth = new THREE.PlaneGeometry(W, H, 40, 24).translate(0, -H / 2, 0); // hangs from y = 0

const clothVertex = /* glsl */ `
  uniform float uTime; uniform float uPhase; uniform float uAmp; uniform float uHang;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vFold;
  float wave(vec2 p) {
    if (uHang > 0.5) {
      // A tapestry: still at the rod, rippling more toward the hem.
      float d = clamp(-p.y / ${H.toFixed(2)}, 0.0, 1.0);
      float w = sin(p.x * 3.1 + uTime * 1.5 + uPhase) * 0.045 + sin(p.y * 6.0 - uTime * 2.2 + p.x * 1.4 + uPhase) * 0.03
              + sin(p.x * 7.0 - uTime * 2.9) * 0.008;
      return w * d * uAmp;
    }
    float u = p.x / ${W.toFixed(2)};
    float w = sin(p.x * 2.4 - uTime * 2.6 + uPhase) * 0.12 + sin(p.x * 4.3 + p.y * 1.6 - uTime * 3.9 + uPhase * 1.7) * 0.04
            + sin(p.y * 3.0 + p.x * 1.1 - uTime * 1.7 + uPhase * .5) * 0.02;
    return w * u * uAmp;
  }
  void main() {
    vUv = uv;
    vec3 p = position;
    float e = 0.01;
    float z = wave(p.xy);
    float dx = (wave(p.xy + vec2(e, 0.)) - z) / e;
    float dy = (wave(p.xy + vec2(0., e)) - z) / e;
    p.z += z;
    if (uHang > 0.5) {
      float d = clamp(-p.y / ${H.toFixed(2)}, 0.0, 1.0);
      p.x += sin(uTime * 0.8 + uPhase) * 0.035 * d * d * uAmp; // the hem sways
    } else {
      p.y -= pow(p.x / ${W.toFixed(2)}, 2.0) * 0.05 * uAmp; // the fly droops a little
    }
    vFold = dx;
    vNormal = normalize(normalMatrix * normalize(vec3(-dx, -dy, 1.0)));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const clothFragment = /* glsl */ `
  uniform sampler2D map; uniform float uGlow; uniform float uDim; uniform float uAlpha; uniform vec3 uRim;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vFold;
  void main() {
    vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 v = normalize(vView);
    vec3 key = normalize(vec3(-0.4, 0.6, 0.75));
    vec4 tex = texture2D(map, uv);
    float diff = max(dot(n, key), 0.0);
    float rim = pow(1.0 - max(dot(n, v), 0.0), 2.0);
    float spec = pow(max(dot(reflect(-key, n), v), 0.0), 20.0) * 0.16;
    vec3 cool = vec3(0.86, 0.92, 1.0);
    vec3 col = tex.rgb * (0.36 + diff * 0.9 * cool) + spec * vec3(1.0, 0.93, 0.78);
    col *= 1.0 - clamp(vFold * 0.3, -0.22, 0.22);
    col += rim * uRim * 0.9 + uGlow * vec3(0.30, 0.24, 0.10);
    gl_FragColor = vec4(col * uDim, uAlpha);
    #include <colorspace_fragment>
  }
`;

function clothMaterial(map: THREE.Texture, phase: number, hang: boolean, rim = new THREE.Color('#c9a65a')) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, uTime: { value: 0 }, uPhase: { value: phase }, uAmp: { value: 1 }, uHang: { value: hang ? 1 : 0 },
      uGlow: { value: 0 }, uDim: { value: 1 }, uAlpha: { value: 1 }, uRim: { value: rim.clone().multiplyScalar(0.35) },
    },
    vertexShader: clothVertex, fragmentShader: clothFragment, side: THREE.DoubleSide, transparent: true,
  });
}

const gold = new THREE.MeshStandardMaterial({ color: '#c9a65a', metalness: 0.9, roughness: 0.3 });
const goldBright = new THREE.MeshStandardMaterial({ color: '#f0d389', metalness: 0.8, roughness: 0.25, emissive: '#3a2a08', emissiveIntensity: 0.6 });

/* ---------- gold dust ---------- */

function makeDust(count: number, spread: THREE.Vector3, color = new THREE.Color('#f3d896')) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread.x;
    pos[i * 3 + 1] = (Math.random() - 0.5) * spread.y;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread.z;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeight: { value: spread.y }, uScale: { value: 1 }, uColor: { value: color } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uHeight; uniform float uScale; attribute float seed; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.08 + seed * 0.18) + uHeight * 0.5, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.5 + seed * 40.0) * 0.22;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.6 + seed * 4.0) * uScale * (9.0 / -mv.z);
        vA = (0.2 + 0.8 * fract(seed * 7.0)) * (0.55 + 0.45 * sin(uTime * 1.8 + seed * 30.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, mat };
}

/** A soft round glow, drawn once on a canvas. */
function glowTexture(inner: string, outer: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---------- shared scene plumbing ---------- */

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  size: { w: number; h: number };
  redraw: () => void;
  dispose: () => void;
}

function makeStage(canvas: HTMLCanvasElement, onFrame: (t: number, dt: number) => void, onResize: (w: number, h: number) => void): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight('#dfe8ff', '#151a26', 1.0));
  const key = new THREE.DirectionalLight('#fff1d6', 2.6);
  key.position.set(-4, 6, 8);
  const rim = new THREE.DirectionalLight('#7fa6e8', 1.4);
  rim.position.set(6, 2, -6);
  scene.add(key, rim);

  const size = { w: 1, h: 1 };
  const still = reducedMotion();
  let raf = 0, last = 0, visible = true, disposed = false;
  const t0 = performance.now();
  const draw = (t: number, dt: number) => { onFrame(t, dt); renderer.render(scene, camera); };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    size.w = Math.max(1, r.width); size.h = Math.max(1, r.height);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    onResize(size.w, size.h);
    if (still) draw(1.2, 0);
  };
  const loop = (now: number) => {
    raf = 0;
    if (!visible || document.hidden || disposed) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    draw((now - t0) / 1000, dt);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!still && !raf && visible && !document.hidden && !disposed) { last = 0; raf = requestAnimationFrame(loop); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
  io.observe(canvas);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const onVis = () => start();
  document.addEventListener('visibilitychange', onVis);
  // Textures arrive after the first frame: still scenes redraw when they do.
  const mgr = THREE.DefaultLoadingManager;
  const prevLoad = mgr.onLoad;
  if (still) mgr.onLoad = () => { prevLoad?.(); if (!disposed) draw(1.2, 0); };
  queueMicrotask(() => { if (disposed) return; resize(); if (still) draw(1.2, 0); else start(); });
  return {
    renderer, scene, camera, size,
    redraw: () => { if (still && !disposed) draw(1.2, 0); },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      if (still) mgr.onLoad = prevLoad;
      scene.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x !== gold && x !== goldBright) x.dispose();
      });
      renderer.dispose();
    },
  };
}

/* ---------- Atlas: the hub hero ---------- */

export interface AtlasCiv { id: string; name: string; flag: string; lat: number; lon: number }
export interface AtlasLabel { text: string; lat: number; lon: number }
export interface AtlasHandle { dispose: () => void; spinTo: (id: string) => void }

const deg = Math.PI / 180;
/** lon 0 faces the camera when the globe is unturned. */
const onSphere = (lat: number, lon: number, r: number) =>
  new THREE.Vector3(Math.cos(lat * deg) * Math.sin(lon * deg) * r, Math.sin(lat * deg) * r, Math.cos(lat * deg) * Math.cos(lon * deg) * r);

/** The land as an equirectangular map: land in the red channel, a soft coastline in green. Drawn once, on demand. */
let landTexture: THREE.CanvasTexture | null = null;
function makeLandTexture() {
  if (landTexture) return landTexture;
  const W = 2048, H = 1024;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, W, H);
  const topo = land110 as unknown as Topology<{ land: GeometryCollection }>;
  const geo = feature(topo, topo.objects.land);
  const path = new Path2D();
  const rings = (coords: number[][][]) => {
    for (const ring of coords) {
      ring.forEach(([lon, lat], i) => {
        const x = ((lon + 180) / 360) * W, y = ((90 - lat) / 180) * H;
        if (i) path.lineTo(x, y); else path.moveTo(x, y);
      });
      path.closePath();
    }
  };
  for (const f of geo.features) {
    const gm = f.geometry;
    if (gm.type === 'Polygon') rings(gm.coordinates);
    else if (gm.type === 'MultiPolygon') gm.coordinates.forEach(rings);
  }
  g.fillStyle = '#f00';
  g.fill(path, 'evenodd');
  g.globalCompositeOperation = 'lighter';
  g.strokeStyle = '#0f0';
  g.lineWidth = 2.2;
  g.lineJoin = 'round';
  g.stroke(path);
  const t = new THREE.CanvasTexture(c);
  // No mipmaps: they would blur the coast and leave a seam where the map's edges meet.
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = THREE.RepeatWrapping;
  landTexture = t;
  return t;
}

const globeVertex = /* glsl */ `
  varying vec3 vObj; varying vec3 vNormal; varying vec3 vView;
  void main() {
    vObj = position;
    vNormal = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const globeFragment = /* glsl */ `
  varying vec3 vObj; varying vec3 vNormal; varying vec3 vView;
  uniform sampler2D uLand;
  float grid(float x, float w) { float f = abs(fract(x - 0.5) - 0.5) / max(fwidth(x), 1e-4); return 1.0 - min(f / w, 1.0); }
  void main() {
    vec3 p = normalize(vObj);
    float lat = asin(clamp(p.y, -1.0, 1.0)) / 3.14159265 * 180.0;
    float lon = atan(p.x, p.z) / 3.14159265 * 180.0;
    vec3 n = normalize(vNormal), v = normalize(vView);
    float facing = max(dot(n, v), 0.0);
    float light = 0.45 + 0.55 * max(dot(n, normalize(vec3(-0.5, 0.6, 0.65))), 0.0);
    vec3 deep = vec3(0.035, 0.055, 0.10), mid = vec3(0.07, 0.12, 0.21);
    vec3 col = mix(deep, mid, light);
    // The land in one colour, a lighter steel blue, with a thin gold coastline.
    vec4 m = texture2D(uLand, vec2(lon / 360.0 + 0.5, lat / 180.0 + 0.5));
    vec3 landCol = mix(vec3(0.13, 0.19, 0.30), vec3(0.26, 0.34, 0.48), light);
    col = mix(col, landCol, m.r);
    col += vec3(0.80, 0.64, 0.33) * m.g * 0.55 * (0.4 + 0.6 * facing);
    // Graticule every 15 degrees, brighter every 45, and a gold equator; fainter over land.
    float g = max(grid(lat / 15.0, 1.0), grid(lon / 15.0, 1.0)) * 0.3;
    g = max(g, max(grid(lat / 45.0, 1.4), grid(lon / 45.0, 1.4)) * 0.5);
    g = max(g, grid(lat / 180.0 + 0.5, 2.2) * 0.8);
    col += vec3(0.80, 0.64, 0.33) * g * (1.0 - 0.55 * m.r) * (0.3 + 0.6 * facing);
    // A cool rim, warm where the key light grazes it.
    float rim = pow(1.0 - facing, 2.6);
    col += mix(vec3(0.25, 0.42, 0.75), vec3(0.95, 0.78, 0.42), light - 0.45) * rim * 0.9;
    // Colours above are already display (sRGB) values, so no linear-to-sRGB step: it would wash the navy out.
    gl_FragColor = vec4(col, 1.0);
  }
`;

interface Planted {
  civ: AtlasCiv; base: THREE.Object3D; holder: THREE.Group; cloth: THREE.Mesh; pole: THREE.Mesh; fin: THREE.Mesh;
  mat: THREE.ShaderMaterial; poleMat: THREE.MeshStandardMaterial; finMat: THREE.MeshStandardMaterial;
  glow: number; facing: number;
  /** Pole height step and which side of the pole the flag flies: the targets the solver picks, and the eased values shown. */
  level: number; side: number; len: number; sideNow: number;
  sx: number; sy: number; u: number; depth: number;
}

// Flag layout, in the holder's own units (the cloth is 1.6 x 0.9).
const FLAG_W = 1.6, FLAG_H = 0.9, POLE_BASE = 1.15, POLE_STEP = 1.0, MAX_LEVEL = 5;
const poleLength = (level: number) => POLE_BASE + level * POLE_STEP;
type Rect = [number, number, number, number];
const overlap = (a: Rect, b: Rect) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
/** Where a flag would sit on screen for a given pole step and side. */
function flagRect(p: Planted, level: number, side: number): Rect {
  const top = p.sy - poleLength(level) * p.u, pad = 3;
  const x0 = side > 0 ? p.sx : p.sx - FLAG_W * p.u;
  return [x0 - pad, top - pad, x0 + FLAG_W * p.u + pad, top + FLAG_H * p.u + pad];
}

function labelMesh(text: string) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 96;
  const g = c.getContext('2d')!;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const paint = () => {
    g.clearRect(0, 0, c.width, c.height);
    g.font = "600 44px 'Rubik Variable', 'Segoe UI', sans-serif";
    (g as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = '14px';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(243, 223, 166, .62)';
    g.fillText(text.toUpperCase(), 256, 50);
    t.needsUpdate = true;
  };
  paint();
  document.fonts?.ready.then(paint);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.235), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  return m;
}

export function mountAtlas(canvas: HTMLCanvasElement, civs: AtlasCiv[], labels: AtlasLabel[], ages: string[], opts: {
  onHover: (civ: AtlasCiv | null, x: number, y: number) => void;
  onPick: (civ: AtlasCiv) => void;
  onFront?: (civ: AtlasCiv) => void;
}): AtlasHandle {
  const R = 2.15;
  const TILT = 0.62; // show the northern hemisphere, where every civilization sits
  const still = reducedMotion();
  const world = new THREE.Group(); // moves as a whole on wide screens
  const tilt = new THREE.Group();
  tilt.rotation.x = TILT;
  const spin = new THREE.Group();
  tilt.add(spin);
  world.add(tilt);
  // Start with Europe and the Middle East turned toward the viewer.
  let rot = -0.5, vel = 0.08, target: number | null = null, dragging = false, hoverId: string | null = null, frontId = '';

  const planted: Planted[] = [];
  const tmp = new THREE.Vector3(), tmpN = new THREE.Vector3(), camDir = new THREE.Vector3(), proj = new THREE.Vector3();
  const FLAG_SCALE = 0.17;

  const stage = makeStage(canvas, (t, dt) => {
    if (!dragging) {
      if (target !== null) {
        const d = target - rot;
        rot += d * Math.min(1, dt * 3.5);
        if (Math.abs(d) < 0.001) target = null;
      } else if (!still) {
        rot += vel * dt;
        vel += (0.08 - vel) * Math.min(1, dt * 0.7);
      }
    }
    spin.rotation.y = rot;
    armillary.rotation.y = -t * 0.05;
    ageRing.rotation.z = t * 0.04;
    world.updateMatrixWorld(true);
    const cam = stage.camera;
    cam.getWorldDirection(camDir);
    const { w: vw, h: vh } = stage.size;
    const pxPerUnitAt1 = vh / (2 * Math.tan((cam.fov / 2) * deg));
    let best: Planted | null = null;
    // Where every pin is on screen, and how big a flag is there.
    for (const p of planted) {
      p.base.getWorldPosition(tmp);
      tmpN.copy(tmp).sub(globeCenter()).normalize();
      p.facing = -tmpN.dot(camDir);
      proj.copy(tmp).project(cam);
      p.sx = ((proj.x + 1) / 2) * vw;
      p.sy = ((1 - proj.y) / 2) * vh;
      p.depth = tmp.clone().sub(cam.position).dot(camDir);
      p.u = (pxPerUnitAt1 / p.depth) * FLAG_SCALE;
      if (!best || p.facing > best.facing) best = p;
    }
    // Keep flags from covering each other: lowest pins first, each takes the shortest free pole, on whichever side is free.
    const live = planted.filter((p) => p.facing > 0.02).sort((a, b) => b.sy - a.sy);
    const placed: Rect[] = [];
    for (const p of live) {
      const cost = (l: number, s: number) => { const r = flagRect(p, l, s); return placed.reduce((sum, q) => sum + overlap(r, q), 0); };
      let pick: [number, number] | null = null;
      for (let l = 0; l <= MAX_LEVEL && !pick; l++) for (const s of [1, -1]) if (!pick && cost(l, s) === 0) pick = [l, s];
      // Stay put while the current spot is still free and nothing lower is, so flags don't flicker.
      if (pick && (p.level !== pick[0] || p.side !== pick[1]) && p.level <= pick[0] && cost(p.level, p.side) === 0) pick = [p.level, p.side];
      if (!pick) {
        let bestCost = Infinity;
        for (let l = 0; l <= MAX_LEVEL; l++) for (const s of [1, -1]) { const c = cost(l, s); if (c < bestCost) { bestCost = c; pick = [l, s]; } }
      }
      [p.level, p.side] = pick!;
      placed.push(flagRect(p, p.level, p.side));
    }
    // Drawn over the globe (never behind it), farthest first.
    [...planted].sort((a, b) => b.depth - a.depth).forEach((p, i) => {
      p.pole.renderOrder = 10 + i * 3; p.fin.renderOrder = 11 + i * 3; p.cloth.renderOrder = 12 + i * 3;
    });
    const ease = dt > 0 ? Math.min(1, dt * 6) : 1;
    for (const p of planted) {
      p.base.getWorldPosition(tmp);
      p.holder.position.copy(tmp);
      p.holder.quaternion.copy(cam.quaternion);
      const hot = p.civ.id === hoverId ? 1 : 0;
      p.glow += (hot - p.glow) * (dt > 0 ? Math.min(1, dt * 8) : 1);
      p.len += (poleLength(p.level) - p.len) * ease;
      p.sideNow += (p.side - p.sideNow) * ease;
      p.holder.scale.setScalar(FLAG_SCALE * (1 + p.glow * 0.2));
      p.pole.scale.y = p.len;
      p.fin.position.y = p.len + 0.05;
      p.cloth.position.set(0.04 * Math.sign(p.sideNow || 1), p.len - 0.02, 0);
      p.cloth.scale.x = p.sideNow;
      const a = THREE.MathUtils.smoothstep(p.facing, 0.0, 0.25);
      p.mat.uniforms.uTime.value = t;
      p.mat.uniforms.uGlow.value = p.glow;
      p.mat.uniforms.uAlpha.value = a;
      p.poleMat.opacity = a;
      p.finMat.opacity = a;
      p.holder.visible = a > 0.01;
    }
    dust.mat.uniforms.uTime.value = t;
    if (best && best.civ.id !== frontId) { frontId = best.civ.id; opts.onFront?.(best.civ); }
  }, (w, h) => {
    const aspect = w / h;
    const wide = w >= 1000;
    const fov = 32;
    stage.camera.fov = fov;
    const half = Math.tan((fov / 2) * deg);
    // Fit the rings (radius ~3.25) in view: by height always, by width too when the globe is centred.
    const fitH = 3.35 / half;
    const fitW = wide ? 0 : 3.35 / (half * aspect);
    const dist = Math.max(fitH, fitW, 11);
    stage.camera.position.set(0, 0.35, dist);
    stage.camera.lookAt(0, 0, 0);
    stage.camera.updateProjectionMatrix();
    world.position.x = wide ? Math.min(dist * half * aspect * 0.5, 6) : 0;
    dust.mat.uniforms.uScale.value = Math.min(window.devicePixelRatio || 1, 2);
  });
  const globeCenter = () => world.position;

  // The globe, a soft halo behind it, and the armillary rings.
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.ShaderMaterial({ vertexShader: globeVertex, fragmentShader: globeFragment, uniforms: { uLand: { value: makeLandTexture() } } }));
  spin.add(globe);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(90,130,210,0.55)', 'rgba(10,16,30,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(R * 3.4);
  halo.position.z = -1.2;
  world.add(halo);

  const armillary = new THREE.Group();
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(R * 1.3, 0.014, 8, 220), gold);
  ringA.rotation.x = Math.PI / 2;
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(R * 1.36, 0.012, 8, 220), gold);
  ringB.rotation.set(Math.PI / 2 + 0.45, 0.25, 0);
  const ringC = new THREE.Mesh(new THREE.TorusGeometry(R * 1.42, 0.01, 8, 220), gold);
  ringC.rotation.set(0.3, 0, 0);
  // Tick marks around the equatorial ring.
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.012, 0.012, 0.09), gold, 72);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    m4.makeRotationY(a).setPosition(Math.sin(a) * R * 1.3, 0, Math.cos(a) * R * 1.3);
    ticks.setMatrixAt(i, m4);
  }
  armillary.add(ringA, ringB, ringC, ticks);
  tilt.add(armillary);

  // The age ring: the game's four age numerals, turning slowly in the plane of the screen.
  const ageRing = new THREE.Group();
  const agePlane = new THREE.Mesh(new THREE.RingGeometry(R * 1.47, R * 1.475, 200), new THREE.MeshBasicMaterial({ color: '#c9a65a', transparent: true, opacity: 0.55 }));
  ageRing.add(agePlane);
  ages.forEach((url, i) => {
    const a = Math.PI / 2 - (i / ages.length) * Math.PI * 2;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
    sp.scale.set(0.001, 0.001, 1);
    // Each numeral keeps its own width (I is narrow, IV is wide).
    const tex = loader.load(url, (t) => {
      const img = t.image as HTMLImageElement;
      sp.scale.set((img.width / img.height) * 0.36, 0.36, 1);
      stage.redraw();
    });
    tex.colorSpace = THREE.SRGBColorSpace;
    sp.material.map = tex;
    sp.position.set(Math.cos(a) * R * 1.47, Math.sin(a) * R * 1.47, 0);
    ageRing.add(sp);
    // Gold beads either side of each numeral.
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), goldBright);
      const ab = a + s * 0.11;
      b.position.set(Math.cos(ab) * R * 1.47, Math.sin(ab) * R * 1.47, 0);
      ageRing.add(b);
    }
  });
  world.add(ageRing);

  // Continent names, set into the globe's surface.
  for (const l of labels) {
    const m = labelMesh(l.text);
    const p = onSphere(l.lat, l.lon, R + 0.005);
    // Lie flat on the surface, reading west to east with north up.
    const z = p.clone().normalize();
    const x = new THREE.Vector3(0, 1, 0).cross(z).normalize();
    const y = z.clone().cross(x);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    m.position.copy(p);
    spin.add(m);
  }

  // A standard for every civilization: a pin at its place on the map, and a flag on a gold pole rising from it.
  // Poles and flags are drawn over the globe so they never sink into it; they fade out as their pin turns away.
  const poleGeo = new THREE.CylinderGeometry(0.04, 0.04, 1, 8).translate(0, 0.5, 0);
  const finialGeo = new THREE.SphereGeometry(0.1, 14, 10);
  const pinGeo = new THREE.SphereGeometry(0.022, 12, 8);
  civs.forEach((c, i) => {
    const base = new THREE.Object3D();
    base.position.copy(onSphere(c.lat, c.lon, R));
    spin.add(base);
    const pin = new THREE.Mesh(pinGeo, goldBright);
    pin.position.copy(base.position);
    spin.add(pin);
    const holder = new THREE.Group();
    const mat = clothMaterial(texture(c.flag, stage.renderer), i * 0.9, false);
    mat.depthTest = false;
    mat.depthWrite = false;
    const cloth = new THREE.Mesh(poleCloth, mat);
    cloth.userData.id = c.id;
    const poleMat = gold.clone(), finMat = goldBright.clone();
    for (const m of [poleMat, finMat]) { m.transparent = true; m.depthTest = false; m.depthWrite = false; }
    const pole = new THREE.Mesh(poleGeo, poleMat);
    const fin = new THREE.Mesh(finialGeo, finMat);
    holder.add(pole, fin, cloth);
    stage.scene.add(holder);
    planted.push({ civ: c, base, holder, cloth, pole, fin, mat, poleMat, finMat, glow: 0, facing: 0, level: 0, side: 1, len: POLE_BASE, sideNow: 1, sx: 0, sy: 0, u: 0, depth: 1 });
  });

  const dust = makeDust(window.innerWidth < 700 ? 140 : 360, new THREE.Vector3(22, 10, 12));
  stage.scene.add(world, dust.points);

  // Turn the globe by dragging sideways (vertical swipes still scroll the page); click or tap a flag to open it.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = (ev: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    const live = planted.filter((p) => p.facing > 0.15);
    const h = ray.intersectObjects(live.map((p) => p.cloth), false)[0];
    return h ? live.find((p) => p.civ.id === h.object.userData.id)?.civ ?? null : null;
  };
  let downX = 0, lastX = 0, lastT = 0, moved = 0;
  const onDown = (ev: PointerEvent) => { dragging = true; downX = lastX = ev.clientX; lastT = performance.now(); moved = 0; target = null; };
  const onMove = (ev: PointerEvent) => {
    if (dragging) {
      const dx = ev.clientX - lastX;
      const now = performance.now();
      moved += Math.abs(dx);
      rot += dx * 0.005;
      vel = (dx * 0.005) / Math.max(0.016, (now - lastT) / 1000);
      lastX = ev.clientX; lastT = now;
      stage.redraw();
    }
    if (ev.pointerType === 'mouse') {
      const c = hit(ev);
      hoverId = c?.id ?? null;
      canvas.style.cursor = c ? 'pointer' : dragging ? 'grabbing' : 'grab';
      opts.onHover(c, ev.clientX, ev.clientY);
      stage.redraw();
    }
  };
  const onUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    vel = Math.max(-2.5, Math.min(2.5, vel));
    if (moved < 6 && Math.abs(ev.clientX - downX) < 6) {
      const c = hit(ev);
      if (c) opts.onPick(c);
    }
  };
  const onLeave = () => { hoverId = null; opts.onHover(null, 0, 0); };
  canvas.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointerleave', onLeave);

  return {
    spinTo: (id) => {
      const c = civs.find((x) => x.id === id);
      if (!c) return;
      let goal = -c.lon * deg;
      goal += Math.round((rot - goal) / (Math.PI * 2)) * Math.PI * 2;
      target = goal;
      hoverId = id;
      if (still) { rot = goal; target = null; stage.redraw(); }
    },
    dispose: () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      dust.points.geometry.dispose();
      stage.dispose();
    },
  };
}

/* ---------- Tapestry: a civilization's flag hanging from a gold rod ---------- */

function makeTapestry(url: string, renderer: THREE.WebGLRenderer, phase: number, rim?: THREE.Color) {
  const group = new THREE.Group();
  const mat = clothMaterial(texture(url, renderer), phase, true, rim);
  const cloth = new THREE.Mesh(hangCloth, mat);
  cloth.position.y = -0.03;
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, W + 0.22, 12), gold);
  rod.rotation.z = Math.PI / 2;
  group.add(cloth, rod);
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), goldBright);
    fin.position.x = s * (W / 2 + 0.13);
    // The cord from each end of the rod up to the hook.
    const len = Math.hypot(W / 2, 0.5);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, len, 6), gold);
    cord.position.set(s * W / 4, 0.25, 0);
    cord.rotation.z = s * Math.atan2(W / 2, 0.5);
    group.add(fin, cord);
  }
  const hook = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), goldBright);
  hook.position.y = 0.5;
  group.add(hook);
  return { group, mat };
}

export function mountTapestry(canvas: HTMLCanvasElement, flag: string): { dispose: () => void } {
  let px = 0, py = 0, cx = 0, cy = 0;
  const stage = makeStage(canvas, (t, dt) => {
    tap.mat.uniforms.uTime.value = t;
    dust.mat.uniforms.uTime.value = t;
    cx += (px - cx) * Math.min(1, dt * 3);
    cy += (py - cy) * Math.min(1, dt * 3);
    tap.group.rotation.y = -0.16 + cx * 0.12;
    tap.group.rotation.x = cy * 0.05;
  }, (w, h) => {
    stage.camera.fov = 30;
    // Keep the whole tapestry and its cords in view at any shape.
    const half = Math.tan(15 * deg);
    const dist = Math.max(1.05 / half, (W / 2 + 0.32) / (half * (w / h)));
    stage.camera.position.set(0, 0, dist);
    stage.camera.lookAt(0, 0, 0);
    stage.camera.updateProjectionMatrix();
  });
  const tap = makeTapestry(flag, stage.renderer, 0);
  tap.group.position.y = 0.2;
  const dust = makeDust(120, new THREE.Vector3(5, 3.5, 2.5));
  stage.scene.add(tap.group, dust.points);
  const onMove = (e: PointerEvent) => {
    px = (e.clientX / window.innerWidth - 0.5) * 2;
    py = -(e.clientY / window.innerHeight - 0.5) * 2;
  };
  if (!reducedMotion()) window.addEventListener('pointermove', onMove);
  return { dispose: () => { window.removeEventListener('pointermove', onMove); dust.points.geometry.dispose(); stage.dispose(); } };
}

/* ---------- Clash: you (blue) and them (red) ---------- */

export function mountClash(canvas: HTMLCanvasElement, left: string, right: string, favor: number): { dispose: () => void } {
  const stage = makeStage(canvas, (t) => {
    a.mat.uniforms.uTime.value = t;
    b.mat.uniforms.uTime.value = t * 1.06;
    dust.mat.uniforms.uTime.value = t * 1.4;
    seam.material.opacity = 0.55 + Math.sin(t * 2.2) * 0.12;
  }, (w, h) => {
    stage.camera.fov = 30;
    const half = Math.tan(15 * deg);
    const dist = Math.max(1.1 / half, 2.45 / (half * (w / h)));
    stage.camera.position.set(0, 0, dist);
    stage.camera.lookAt(0, 0, 0);
    stage.camera.updateProjectionMatrix();
  });
  const a = makeTapestry(left, stage.renderer, 0, new THREE.Color('#4d8fe6'));
  const b = makeTapestry(right, stage.renderer, 1.7, new THREE.Color('#e0574a'));
  const up = (f: number) => 1 + Math.max(0, f) * 0.12;
  a.group.position.set(-1.05, 0.25, 0);
  a.group.rotation.y = 0.38;
  a.group.scale.setScalar(0.78 * up(favor));
  b.group.position.set(1.05, 0.25, 0);
  b.group.rotation.y = -0.38;
  b.group.scale.setScalar(0.78 * up(-favor));
  a.mat.uniforms.uDim.value = 0.84 + Math.max(0, favor) * 0.35;
  b.mat.uniforms.uDim.value = 0.84 + Math.max(0, -favor) * 0.35;
  const seam = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('rgba(243,223,166,0.9)', 'rgba(243,223,166,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  seam.scale.set(0.5, 2.6, 1);
  seam.position.z = -0.3;
  const dust = makeDust(150, new THREE.Vector3(4.5, 3, 2));
  stage.scene.add(a.group, b.group, seam, dust.points);
  return { dispose: () => { dust.points.geometry.dispose(); stage.dispose(); } };
}
