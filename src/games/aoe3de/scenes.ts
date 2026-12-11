/* three.js scenes for the Age of Empires III pages: silk flags that wave in a shader, on gold poles, with drifting gold dust.
   - FlagRing: the hub hero, all 24 civilizations on a ring you can turn; click a flag to open its civ.
   - Banner: one large flag for a civilization page.
   - Clash: two flags facing each other for the Matchup Advisor.
   Every scene caps the pixel ratio, pauses when off screen or in a hidden tab, and draws a single still frame
   when the device asks for reduced motion. Without WebGL the page shows the flat flags instead. */
import * as THREE from 'three';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const BG = new THREE.Color('#0d0703');
const loader = new THREE.TextureLoader();
const textures = new Map<string, THREE.Texture>();
function flagTexture(url: string, renderer: THREE.WebGLRenderer) {
  let t = textures.get(url);
  if (!t) {
    t = loader.load(url);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    textures.set(url, t);
  }
  return t;
}

/* ---------- the flag ---------- */

const FLAG_W = 1.5, FLAG_H = 1.0;
const flagGeometry = new THREE.PlaneGeometry(FLAG_W, FLAG_H, 36, 24).translate(FLAG_W / 2, 0, 0); // x = 0 at the pole

const flagVertex = /* glsl */ `
  uniform float uTime; uniform float uPhase; uniform float uAmp;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vFold;
  float wave(vec2 p) {
    float u = p.x / ${FLAG_W.toFixed(2)};
    float w = sin(p.x * 2.4 - uTime * 2.6 + uPhase) * 0.13
            + sin(p.x * 4.3 + p.y * 1.6 - uTime * 3.9 + uPhase * 1.7) * 0.045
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
    // The cloth droops a little away from the pole.
    p.y -= pow(p.x / ${FLAG_W.toFixed(2)}, 2.0) * 0.06 * uAmp;
    vFold = dx;
    vNormal = normalize(normalMatrix * normalize(vec3(-dx, -dy, 1.0)));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vView = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;
const flagFragment = /* glsl */ `
  uniform sampler2D map; uniform float uGlow; uniform vec3 uFogColor; uniform float uFogNear; uniform float uFogFar; uniform float uDim;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vView; varying float vFold;
  void main() {
    vec2 uv = gl_FrontFacing ? vUv : vec2(1.0 - vUv.x, vUv.y);
    vec3 n = normalize(gl_FrontFacing ? vNormal : -vNormal);
    vec3 v = normalize(vView);
    vec3 key = normalize(vec3(-0.45, 0.55, 0.75));
    vec3 rim = normalize(vec3(0.7, 0.2, -0.6));
    vec4 tex = texture2D(map, uv);
    float diff = max(dot(n, key), 0.0);
    float back = max(dot(n, rim), 0.0) * 0.35;
    float spec = pow(max(dot(reflect(-key, n), v), 0.0), 18.0) * 0.18;
    vec3 warm = vec3(1.0, 0.86, 0.62);
    vec3 col = tex.rgb * (0.32 + diff * 0.95 * warm + back * vec3(1.0, 0.75, 0.4)) + spec * warm;
    col *= 1.0 - clamp(vFold * 0.35, -0.25, 0.25);  // shade the folds
    col += uGlow * vec3(0.32, 0.22, 0.08);
    col *= uDim;
    float depth = length(vView);
    float fog = smoothstep(uFogNear, uFogFar, depth);
    gl_FragColor = vec4(mix(col, uFogColor, fog), 1.0);
    #include <colorspace_fragment>
  }
`;

function flagMaterial(map: THREE.Texture, phase: number, fog: { near: number; far: number }) {
  return new THREE.ShaderMaterial({
    uniforms: {
      map: { value: map }, uTime: { value: 0 }, uPhase: { value: phase }, uAmp: { value: 1 }, uGlow: { value: 0 }, uDim: { value: 1 },
      uFogColor: { value: BG.clone().convertSRGBToLinear() }, uFogNear: { value: fog.near }, uFogFar: { value: fog.far },
    },
    vertexShader: flagVertex,
    fragmentShader: flagFragment,
    side: THREE.DoubleSide,
  });
}

const gold = new THREE.MeshStandardMaterial({ color: '#c9953f', metalness: 0.85, roughness: 0.32 });
const poleGeometry = new THREE.CylinderGeometry(0.035, 0.045, 3.1, 12).translate(0, -1.0, 0);
const finialGeometry = new THREE.SphereGeometry(0.08, 16, 12);

interface Flag { group: THREE.Group; cloth: THREE.Mesh; mat: THREE.ShaderMaterial; id: string; lift: number; glow: number }

function makeFlag(url: string, id: string, renderer: THREE.WebGLRenderer, phase: number, fog: { near: number; far: number }): Flag {
  const group = new THREE.Group();
  const mat = flagMaterial(flagTexture(url, renderer), phase, fog);
  const cloth = new THREE.Mesh(flagGeometry, mat);
  cloth.position.set(0.03, 0.02, 0);
  cloth.userData.id = id;
  const pole = new THREE.Mesh(poleGeometry, gold);
  const finial = new THREE.Mesh(finialGeometry, gold);
  finial.position.y = 0.6;
  group.add(cloth, pole, finial);
  return { group, cloth, mat, id, lift: 0, glow: 0 };
}

/* ---------- gold dust ---------- */

function makeDust(count: number, spread: THREE.Vector3) {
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
    uniforms: { uTime: { value: 0 }, uHeight: { value: spread.y }, uScale: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uHeight; uniform float uScale; attribute float seed; varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.12 + seed * 0.25) + uHeight * 0.5, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.6 + seed * 40.0) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (2.0 + seed * 5.0) * uScale * (8.0 / -mv.z);
        vA = (0.25 + 0.75 * fract(seed * 7.0)) * (0.6 + 0.4 * sin(uTime * 2.0 + seed * 30.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d) * vA;
        gl_FragColor = vec4(1.0, 0.82, 0.45, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, mat };
}

/* ---------- shared scene plumbing ---------- */

interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  size: { w: number; h: number };
  dispose: () => void;
}

function makeStage(canvas: HTMLCanvasElement, onFrame: (t: number, dt: number) => void, onResize: (w: number, h: number) => void): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight('#ffe7bd', '#2a1608', 1.1));
  const key = new THREE.DirectionalLight('#ffd9a0', 2.4);
  key.position.set(-4, 6, 8);
  const rim = new THREE.DirectionalLight('#ff9a4a', 1.2);
  rim.position.set(6, 2, -6);
  scene.add(key, rim);

  const size = { w: 1, h: 1 };
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    size.w = Math.max(1, r.width); size.h = Math.max(1, r.height);
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    onResize(size.w, size.h);
    if (still) draw(0.9, 0);
  };
  const still = reducedMotion();
  let raf = 0, last = 0, visible = true, t0 = performance.now();
  const draw = (t: number, dt: number) => { onFrame(t, dt); renderer.render(scene, camera); };
  const loop = (now: number) => {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    draw((now - t0) / 1000, dt);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!still && !raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); });
  io.observe(canvas);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const onVis = () => start();
  document.addEventListener('visibilitychange', onVis);
  // First size and frame once the caller has added its objects.
  let disposed = false;
  queueMicrotask(() => { if (disposed) return; resize(); if (still) draw(0.9, 0); else start(); });
  // Still scenes redraw on demand (for example while dragging).
  (renderer as unknown as { redraw: () => void }).redraw = () => { if (still) draw(0.9, 0); };
  return {
    renderer, scene, camera, size,
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && m !== gold) m.dispose(); });
      renderer.dispose();
    },
  };
}
const redraw = (s: Stage) => (s.renderer as unknown as { redraw: () => void }).redraw();

/* ---------- FlagRing: the hub hero ---------- */

export interface RingCiv { id: string; name: string; flag: string }
export interface RingHandle { dispose: () => void; spinTo: (id: string) => void }

export function mountFlagRing(canvas: HTMLCanvasElement, civs: RingCiv[], opts: {
  onHover: (civ: RingCiv | null, x: number, y: number) => void;
  onPick: (civ: RingCiv) => void;
  onFront?: (civ: RingCiv) => void;
}): RingHandle {
  const N = civs.length;
  const R = 6.2;
  const ring = new THREE.Group();
  const flags: Flag[] = [];
  let stageRef: Stage | null = null;
  let rot = 0, vel = 0.12, target: number | null = null, dragging = false, hoverId: string | null = null, frontIdx = -1;
  const still = reducedMotion();
  const fog = { near: 15, far: 28 };

  const stage = makeStage(canvas, (t, dt) => {
    if (!dragging) {
      if (target !== null) {
        const d = target - rot;
        rot += d * Math.min(1, dt * 4);
        if (Math.abs(d) < 0.001) target = null;
      } else if (!still) {
        rot += vel * dt;
        vel += (0.12 - vel) * Math.min(1, dt * 0.8); // ease back to the idle spin after a flick
      }
    }
    ring.rotation.y = rot;
    for (const f of flags) {
      f.mat.uniforms.uTime.value = t;
      const hot = f.id === hoverId ? 1 : 0;
      f.lift += (hot * 0.28 - f.lift) * Math.min(1, dt * 8 || 1);
      f.glow += (hot - f.glow) * Math.min(1, dt * 8 || 1);
      f.group.position.y = f.lift;
      f.mat.uniforms.uGlow.value = f.glow;
    }
    dust.mat.uniforms.uTime.value = t;
    // Which flag is nearest the viewer.
    const idx = ((Math.round(-rot / (Math.PI * 2 / N)) % N) + N) % N;
    if (idx !== frontIdx) { frontIdx = idx; opts.onFront?.(civs[idx]); }
  }, (w, h) => {
    const narrow = w < 700, wide = w >= 1000;
    stage.camera.fov = narrow ? 38 : 30;
    stage.camera.position.set(0, wide ? 2.4 : 2.8, R + (wide ? 12.5 : narrow ? 12 : 11));
    stage.camera.lookAt(0, 0.1, 0);
    stage.camera.updateProjectionMatrix();
    // Wide screens: the ring sits to the right of the title.
    ring.position.x = wide ? Math.min(7, (w / h) * 3.4) : 0;
    dust.mat.uniforms.uScale.value = Math.min(window.devicePixelRatio || 1, 2);
  });
  stageRef = stage;

  civs.forEach((c, i) => {
    const f = makeFlag(c.flag, c.id, stage.renderer, i * 0.7, fog);
    const a = (i / N) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.sin(a) * R, 0, Math.cos(a) * R);
    holder.rotation.y = a;
    holder.add(f.group);
    ring.add(holder);
    flags.push(f);
  });
  const dust = makeDust(window.innerWidth < 700 ? 160 : 420, new THREE.Vector3(22, 9, 16));
  stage.scene.add(ring, dust.points);
  stage.scene.background = null;

  // Turning the ring: drag sideways (vertical swipes still scroll the page), click or tap a flag to open it.
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = (ev: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, stage.camera);
    const h = ray.intersectObjects(flags.map((f) => f.cloth), false)[0];
    return h ? civs.find((c) => c.id === h.object.userData.id) ?? null : null;
  };
  let downX = 0, lastX = 0, lastT = 0, moved = 0;
  const onDown = (ev: PointerEvent) => { dragging = true; downX = lastX = ev.clientX; lastT = performance.now(); moved = 0; target = null; };
  const onMove = (ev: PointerEvent) => {
    if (dragging) {
      const dx = ev.clientX - lastX;
      const now = performance.now();
      moved += Math.abs(dx);
      rot += dx * 0.006;
      vel = (dx * 0.006) / Math.max(0.016, (now - lastT) / 1000);
      lastX = ev.clientX; lastT = now;
      redraw(stage);
    }
    if (ev.pointerType === 'mouse') {
      const c = hit(ev);
      hoverId = c?.id ?? null;
      canvas.style.cursor = c ? 'pointer' : dragging ? 'grabbing' : 'grab';
      opts.onHover(c, ev.clientX, ev.clientY);
      redraw(stage);
    }
  };
  const onUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    vel = Math.max(-3, Math.min(3, vel));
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
      const i = civs.findIndex((c) => c.id === id);
      if (i < 0) return;
      const step = Math.PI * 2 / N;
      let goal = -i * step;
      // Take the short way round.
      goal += Math.round((rot - goal) / (Math.PI * 2)) * Math.PI * 2;
      target = goal;
      hoverId = id;
      if (still) { rot = goal; target = null; redraw(stage); }
    },
    dispose: () => {
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointerleave', onLeave);
      dust.points.geometry.dispose();
      stageRef?.dispose();
    },
  };
}

/* ---------- Banner: one civilization's flag ---------- */

export function mountBanner(canvas: HTMLCanvasElement, flag: string): { dispose: () => void } {
  const fog = { near: 30, far: 60 };
  let px = 0, py = 0, cx = 0, cy = 0;
  let f: Flag;
  const stage = makeStage(canvas, (t, dt) => {
    f.mat.uniforms.uTime.value = t;
    dust.mat.uniforms.uTime.value = t;
    cx += (px - cx) * Math.min(1, dt * 3);
    cy += (py - cy) * Math.min(1, dt * 3);
    stage.camera.position.x = cx * 0.6;
    stage.camera.position.y = 0.25 + cy * 0.35;
    stage.camera.lookAt(0.55, 0.1, 0);
  }, (w) => {
    stage.camera.fov = 30;
    stage.camera.position.set(0, 0.25, w < 500 ? 5.4 : 4.6);
    stage.camera.lookAt(0.55, 0.1, 0);
    stage.camera.updateProjectionMatrix();
  });
  f = makeFlag(flag, 'banner', stage.renderer, 0, fog);
  f.group.scale.setScalar(1.55);
  f.group.position.set(-0.6, -0.1, 0);
  f.group.rotation.y = -0.18;
  const dust = makeDust(140, new THREE.Vector3(6, 4, 3));
  stage.scene.add(f.group, dust.points);
  const onMove = (e: PointerEvent) => {
    px = (e.clientX / window.innerWidth - 0.5) * 2;
    py = -(e.clientY / window.innerHeight - 0.5) * 2;
  };
  if (!reducedMotion()) window.addEventListener('pointermove', onMove);
  return { dispose: () => { window.removeEventListener('pointermove', onMove); dust.points.geometry.dispose(); stage.dispose(); } };
}

/* ---------- Clash: two flags face each other ---------- */

export function mountClash(canvas: HTMLCanvasElement, left: string, right: string, favor: number): { dispose: () => void } {
  const fog = { near: 30, far: 60 };
  let a: Flag, b: Flag;
  const stage = makeStage(canvas, (t) => {
    a.mat.uniforms.uTime.value = t;
    b.mat.uniforms.uTime.value = t * 1.07;
    dust.mat.uniforms.uTime.value = t * 1.6;
    // The favoured side stands a little taller and brighter.
    a.mat.uniforms.uDim.value = 0.86 + Math.max(0, favor) * 0.3;
    b.mat.uniforms.uDim.value = 0.86 + Math.max(0, -favor) * 0.3;
  }, (w) => {
    stage.camera.fov = 30;
    stage.camera.position.set(0, 0.35, w < 520 ? 7.6 : 6.2);
    stage.camera.lookAt(0, 0.15, 0);
    stage.camera.updateProjectionMatrix();
  });
  a = makeFlag(left, 'left', stage.renderer, 0, fog);
  b = makeFlag(right, 'right', stage.renderer, 1.9, fog);
  a.group.position.set(-1.75, favor > 0.08 ? 0.12 : 0, 0);
  a.group.rotation.z = -0.1;
  b.group.position.set(1.75, favor < -0.08 ? 0.12 : 0, 0);
  b.group.rotation.set(0, Math.PI, -0.1);
  const dust = makeDust(160, new THREE.Vector3(5, 4, 2.5));
  stage.scene.add(a.group, b.group, dust.points);
  return { dispose: () => { dust.points.geometry.dispose(); stage.dispose(); } };
}
