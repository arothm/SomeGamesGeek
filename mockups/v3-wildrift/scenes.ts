/* three.js scenes for the Wild Rift v3 mockup, in the game's hextech look: deep blue, gold metal and teal energy.
   - Core: the overview hero. A faceted hextech crystal inside turning gold rings with tick marks, teal motes rising
     around it. It sits behind the champion spotlight card and pulses in the new lane's colour when the lane changes.
   - Seam: the Matchup Advisor's versus banner. A crackling energy seam between the two splash arts, blue on your
     side and red on theirs, with sparks thrown off; the seam leans toward the side that is behind.
   Both are drawn from geometry and shaders only (no image textures, so no cross-origin art in WebGL). Every scene caps
   the pixel ratio, pauses off screen and in hidden tabs, and draws one still frame when the device asks for reduced
   motion. Without WebGL the pages keep their CSS look. */
import * as THREE from 'three';

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

const GOLD = new THREE.Color('#c8aa6e');
const TEAL = new THREE.Color('#0ac8b9');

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
  renderer.toneMappingExposure = 1.1;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight('#cfe6ff', '#0a1220', 1.1));
  const key = new THREE.DirectionalLight('#fff0d0', 2.4);
  key.position.set(-4, 6, 8);
  const rim = new THREE.DirectionalLight('#38e0d2', 2.2);
  rim.position.set(5, -2, -5);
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
    if (still) draw(2.4, 0);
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
  queueMicrotask(() => { if (disposed) return; resize(); if (still) draw(2.4, 0); else start(); });
  return {
    renderer, scene, camera, size,
    redraw: () => { if (still && !disposed) draw(2.4, 0); },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) x.dispose();
      });
      renderer.dispose();
    },
  };
}

/* ---------- motes: small glowing points drifting upward ---------- */

function makeMotes(count: number, radius: number, height: number) {
  const pos = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, r = radius * (0.35 + Math.random() * 0.65);
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = (Math.random() - 0.5) * height;
    pos[i * 3 + 2] = Math.sin(a) * r * 0.6;
    seed[i] = Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uHeight: { value: height }, uScale: { value: 1 }, uA: { value: TEAL.clone() }, uB: { value: GOLD.clone() } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uHeight; uniform float uScale; attribute float seed; varying float vA; varying float vSeed;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.12 + seed * 0.3) + uHeight * 0.5, uHeight) - uHeight * 0.5;
        p.x += sin(uTime * 0.6 + seed * 50.0) * 0.18;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = (1.4 + seed * 3.6) * uScale * (10.0 / -mv.z);
        float edge = 1.0 - smoothstep(0.32, 0.5, abs(p.y / uHeight));
        vA = edge * (0.25 + 0.75 * fract(seed * 7.0)) * (0.55 + 0.45 * sin(uTime * 2.0 + seed * 30.0));
        vSeed = seed;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uA; uniform vec3 uB; varying float vA; varying float vSeed;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        vec3 c = mix(uA, uB, step(0.72, vSeed));
        gl_FragColor = vec4(c * (0.8 + a), a * vA);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  return { points: new THREE.Points(geo, mat), mat };
}

/* ---------- Core: the overview hero ---------- */

/** A ring of short radial ticks, drawn as line segments (every fifth one longer). */
function tickRing(r: number, count: number, len: number, color: THREE.Color, opacity: number) {
  const pts: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const l = i % 5 === 0 ? len * 2.2 : len;
    pts.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * (r + l), Math.sin(a) * (r + l), 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
}

/** A thin circle with gaps: `arcs` pieces of `fill` of their share each. */
function dashedRing(r: number, arcs: number, fill: number, color: THREE.Color, opacity: number) {
  const pts: number[] = [];
  const steps = 18;
  for (let k = 0; k < arcs; k++) {
    const a0 = (k / arcs) * Math.PI * 2, span = (fill / arcs) * Math.PI * 2;
    for (let s = 0; s < steps; s++) {
      const a = a0 + (span * s) / steps, b = a0 + (span * (s + 1)) / steps;
      pts.push(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(b) * r, Math.sin(b) * r, 0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
}

const crystalVertex = /* glsl */ `
  varying vec3 vN; varying vec3 vV;
  void main() {
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const crystalFragment = /* glsl */ `
  uniform vec3 uCore; uniform vec3 uEdge; uniform float uTime; uniform float uPulse;
  varying vec3 vN; varying vec3 vV;
  void main() {
    vec3 n = normalize(vN), v = normalize(vV);
    float f = pow(1.0 - abs(dot(n, v)), 2.2);
    float facet = 0.55 + 0.45 * dot(n, normalize(vec3(-0.4, 0.7, 0.6)));
    float shimmer = 0.5 + 0.5 * sin(uTime * 2.4 + dot(n, vec3(3.0, 5.0, 2.0)));
    vec3 c = uCore * (0.25 + 0.5 * facet) + uEdge * f * (1.2 + uPulse * 2.0) + uEdge * shimmer * 0.12;
    gl_FragColor = vec4(c, 0.78 + f * 0.22);
  }`;

export interface CoreHandle { dispose: () => void; pulse: (hex: string) => void }

export function mountCore(canvas: HTMLCanvasElement): CoreHandle {
  const rig = new THREE.Group();
  const spin = new THREE.Group();
  rig.add(spin);

  // The crystal: a stretched octahedron with gold edges, and a smaller one turning inside it.
  const crystalMat = new THREE.ShaderMaterial({
    uniforms: { uCore: { value: new THREE.Color('#0b3a52') }, uEdge: { value: TEAL.clone() }, uTime: { value: 0 }, uPulse: { value: 0 } },
    vertexShader: crystalVertex, fragmentShader: crystalFragment, transparent: true,
  });
  const crystalGeo = new THREE.OctahedronGeometry(0.62, 0).scale(1, 1.55, 1);
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(crystalGeo), new THREE.LineBasicMaterial({ color: '#f0d9a0', transparent: true, opacity: 0.9 }));
  crystal.add(edges);
  const inner = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: '#7ff6ec', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  crystal.add(inner);
  spin.add(crystal);

  // A soft glow behind the crystal.
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: TEAL.clone() }, uPulse: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uPulse; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.6) * (0.55 + uPulse * 0.6); gl_FragColor = vec4(uColor * a, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), glowMat);
  glow.position.z = -0.6;
  rig.add(glow);

  // Rings: gold ticks, a gold hexagon, a teal dashed circle and an outer faint ring, each turning at its own pace.
  const ringA = tickRing(1.55, 90, 0.05, GOLD, 0.55);
  const hexGeo = new THREE.TorusGeometry(1.28, 0.012, 6, 6);
  const hex = new THREE.Mesh(hexGeo, new THREE.MeshStandardMaterial({ color: '#c8aa6e', metalness: 0.9, roughness: 0.3, emissive: '#3a2a08', emissiveIntensity: 0.6 }));
  hex.rotation.z = Math.PI / 6;
  const ringB = dashedRing(1.82, 12, 0.62, TEAL, 0.75);
  const ringC = dashedRing(2.15, 3, 0.85, GOLD, 0.32);
  const ringD = tickRing(2.32, 36, 0.06, TEAL, 0.35);
  const rings = new THREE.Group();
  rings.add(ringA, hex, ringB, ringC, ringD);
  rings.rotation.x = -0.32;
  rig.add(rings);

  // Shockwave ring for lane changes.
  const waveMat = new THREE.MeshBasicMaterial({ color: TEAL.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const wave = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 96), waveMat);
  wave.rotation.x = -0.32;
  rig.add(wave);

  const motes = makeMotes(180, 2.6, 5.2);
  rig.add(motes.points);

  let pulse = 0, waveT = 1;
  const target = new THREE.Vector2(), look = new THREE.Vector2();
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    target.set(((e.clientX - r.left) / r.width - 0.5) * 2, ((e.clientY - r.top) / r.height - 0.5) * 2);
  };
  window.addEventListener('pointermove', onMove, { passive: true });

  const stage = makeStage(canvas, (t, dt) => {
    crystalMat.uniforms.uTime.value = t;
    motes.mat.uniforms.uTime.value = t;
    crystal.rotation.y = t * 0.45;
    crystal.position.y = Math.sin(t * 1.1) * 0.06;
    inner.rotation.y = -t * 1.3;
    ringA.rotation.z = t * 0.08;
    hex.rotation.z = Math.PI / 6 - t * 0.12;
    ringB.rotation.z = -t * 0.22;
    ringC.rotation.z = t * 0.05;
    ringD.rotation.z = -t * 0.03;
    pulse = Math.max(0, pulse - dt * 1.3);
    crystalMat.uniforms.uPulse.value = pulse;
    glowMat.uniforms.uPulse.value = pulse;
    waveT = Math.min(1, waveT + dt * 0.9);
    const s = 1 + waveT * 1.6;
    wave.scale.set(s, s, s);
    waveMat.opacity = (1 - waveT) * 0.8;
    look.lerp(target, 0.05);
    rig.rotation.y = look.x * 0.22;
    rig.rotation.x = look.y * 0.12;
  }, (w, h) => {
    const portrait = h > w * 1.05;
    stage.camera.position.set(0, 0, portrait ? 8.2 : 7);
    motes.mat.uniforms.uScale.value = Math.min(2, Math.max(0.8, h / 520));
  });
  stage.scene.add(rig);

  return {
    pulse: (hex: string) => {
      const c = new THREE.Color(hex);
      crystalMat.uniforms.uEdge.value.copy(c);
      glowMat.uniforms.uColor.value.copy(c);
      waveMat.color.copy(c);
      (ringB.material as THREE.LineBasicMaterial).color.copy(c);
      (ringD.material as THREE.LineBasicMaterial).color.copy(c);
      motes.mat.uniforms.uA.value.copy(c);
      pulse = 1; waveT = 0;
      stage.redraw();
    },
    dispose: () => { window.removeEventListener('pointermove', onMove); stage.dispose(); },
  };
}

/* ---------- Seam: the versus banner ---------- */

const seamFragment = /* glsl */ `
  uniform float uTime; uniform float uFavor; uniform vec2 uRes; uniform vec3 uBlue; uniform vec3 uRed;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x), f = fract(x); return mix(hash(i), hash(i + 1.0), f * f * (3.0 - 2.0 * f)); }
  void main() {
    vec2 p = vUv;
    float aspect = uRes.x / uRes.y;
    // The seam runs top to bottom with a lean, sitting a little toward the side that is behind.
    float cx = 0.5 - uFavor * 0.05 + (p.y - 0.5) * -0.12;
    float jag = (noise(p.y * 9.0 + uTime * 3.0) - 0.5) * 0.035 + (noise(p.y * 31.0 - uTime * 7.0) - 0.5) * 0.012;
    float x = (p.x - cx - jag) * aspect;
    float core = exp(-abs(x) * 160.0);
    float halo = exp(-abs(x) * 14.0) * 0.55;
    float flick = 0.75 + 0.25 * noise(uTime * 12.0 + p.y * 4.0);
    vec3 side = mix(uBlue, uRed, smoothstep(-0.03, 0.03, x));
    vec3 c = side * halo * flick + vec3(1.0, 0.97, 0.9) * core * flick;
    float a = clamp(core + halo, 0.0, 1.0);
    gl_FragColor = vec4(c, a);
  }`;

export function mountSeam(canvas: HTMLCanvasElement, favor: number): { dispose: () => void } {
  const blue = new THREE.Color('#3aa0ff'), red = new THREE.Color('#ff4e5b');
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFavor: { value: favor }, uRes: { value: new THREE.Vector2(1, 1) }, uBlue: { value: blue }, uRed: { value: red } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: seamFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;

  // Sparks: short-lived points thrown off the seam toward both sides.
  const N = 140;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), col = new Float32Array(N * 3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  sparkGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.05, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  let halfW = 2, halfH = 1;
  const spawn = (i: number) => {
    const y = (Math.random() - 0.5) * 2 * halfH;
    const x = (-favor * 0.1 - (y / halfH) * 0.12) * halfW; // on the seam's line
    pos.set([x, y, 0], i * 3);
    const dir = Math.random() < 0.5 ? -1 : 1;
    vel.set([dir * (0.6 + Math.random() * 1.6), (Math.random() - 0.3) * 0.8, 0], i * 3);
    life[i] = 0.3 + Math.random() * 0.7;
    const c = dir < 0 ? blue : red;
    col.set([c.r * 1.4, c.g * 1.4, c.b * 1.4], i * 3);
  };

  const stage = makeStage(canvas, (t, dt) => {
    mat.uniforms.uTime.value = t;
    for (let i = 0; i < N; i++) {
      life[i] -= dt;
      if (life[i] <= 0) { spawn(i); continue; }
      pos[i * 3] += vel[i * 3] * dt;
      pos[i * 3 + 1] += vel[i * 3 + 1] * dt;
      vel[i * 3 + 1] -= dt * 0.9;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }, (w, h) => {
    mat.uniforms.uRes.value.set(w, h);
    const cam = stage.camera;
    cam.position.set(0, 0, 5);
    halfH = Math.tan((cam.fov * Math.PI) / 360) * 5;
    halfW = halfH * cam.aspect;
    for (let i = 0; i < N; i++) { spawn(i); life[i] *= Math.random(); }
  });
  stage.scene.add(quad, sparks);
  return { dispose: stage.dispose };
}
