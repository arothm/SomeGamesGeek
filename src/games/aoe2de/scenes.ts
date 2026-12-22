/* The Age of Empires II overview: a cathedral rose window. Stone tracery and stained glass come from one shader; the 56 civs'
   shields sit in its three wreaths of medallions (8, 16 and 32) and the featured civ in the middle. Light moves behind the glass
   and falls into the room. Drag to turn the wreaths, point at a shield to light it, click to open its civ.
   It pauses off screen, caps the pixel ratio and draws one still frame when the device asks for reduced motion. */
import * as THREE from 'three';
import { CENTER, RINGS, seatOf, SIZE, type WindowCiv } from './rose';

const loader = new THREE.TextureLoader();
const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const quad = /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const noise = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

const ringList = RINGS.map((r) => `ring(p, ${r.in.toFixed(4)}, ${r.out.toFixed(4)}, ${r.at.toFixed(4)}, ${r.n.toFixed(1)}, ${(r.seat / 2).toFixed(4)}, uRot[${RINGS.indexOf(r)}], ${RINGS.indexOf(r).toFixed(1)}, d, glass, open);`).join('\n    ');

const windowFragment = /* glsl */ `
  uniform float uTime; uniform float uShow; uniform float uRot[3]; uniform vec2 uSun; uniform float uPixel; uniform vec3 uHot; uniform vec3 uGlass;
  varying vec2 vP;
  const float PI = 3.14159265;
  ${noise}
  // Lapis, ruby, amber and emerald: the four glasses of an old window.
  vec3 pane(float k) {
    k = mod(k, 4.);
    return k < .5 ? vec3(.05, .17, .62) : k < 1.5 ? vec3(.62, .05, .07) : k < 2.5 ? vec3(.92, .5, .07) : vec3(.04, .42, .22);
  }
  // Leaded pieces: distance to the nearest lead line and a shade per piece.
  vec2 lead(vec2 p) {
    vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)); vec2 o = vec2(hash(i + g), hash(i + g + 7.7)) * .8 + .1; float l = length(g + o - f);
      if (l < a) { b = a; a = l; id = hash(i + g + 3.1); } else if (l < b) b = l;
    }
    return vec2(b - a, id);
  }
  void ring(vec2 p, float a, float b, float at, float n, float rad, float rot, float k, inout float d, inout vec3 glass, inout float open) {
    float r = length(p);
    if (r < a || r > b) return;
    float ang = atan(p.x, p.y) - rot, w = 2. * PI / n;
    float s = floor(ang / w + .5), off = ang - s * w, id = mod(s, n);
    vec2 q = vec2(sin(off), cos(off)) * r - vec2(0., at);
    float medal = length(q) - rad;
    d = min(d, abs(medal) - .009);
    d = min(d, max(abs(abs(off) - w * .5) * r - .0075, -medal - .004)); // mullions between the seats
    d = min(d, min(abs(r - a), abs(r - b)) - .012);
    vec2 l = lead(vec2(off * r, r) * 9. + id * 3.7 + k * 11.);
    float in_ = step(medal, 0.);
    float half_ = step(0., off);
    vec3 outer = pane(id + k + half_ * 2. * step(at, r)) * (.6 + .75 * l.y);
    glass = mix(outer * mix(.25, 1., smoothstep(.02, .02 + max(.05, uPixel * 14.), l.x)), vec3(.10, .09, .13) * (1.2 - length(q) / rad * .5), in_);
    open = max(open, smoothstep(k * .22, k * .22 + .45, uShow));
  }
  float ribs(vec2 p, float r, float a, float b, float at, float n, float rad, float rot) {
    if (r < a || r > b) return 9.;
    float w = 2. * PI / n, ang = atan(p.x, p.y) - rot, off = ang - floor(ang / w + .5) * w;
    float medal = length(vec2(sin(off), cos(off)) * r - vec2(0., at)) - rad;
    return min(min(abs(medal) - .009, max(abs(abs(off) - w * .5) * r - .0075, -medal - .004)), min(abs(r - a), abs(r - b)) - .012);
  }
  float stone(vec2 p, out vec3 glass, out float open) {
    float d = 9.; glass = vec3(0.); open = 0.; float r = length(p);
    ${ringList}
    if (r < ${CENTER.toFixed(4)}) {
      float ang = atan(p.x, p.y), w = PI / 6.;
      vec2 l = lead(p * 11. + 40.);
      glass = mix(pane(floor(ang / w + .5) + 8.) * (.6 + .7 * l.y) * smoothstep(0., .09, l.x), vec3(.12, .10, .12), step(r, ${(CENTER * 0.82).toFixed(4)}));
      d = min(d, min(abs(r - ${CENTER.toFixed(4)}) - .016, abs(r - ${(CENTER * 0.82).toFixed(4)}) - .007));
      open = smoothstep(0., .3, uShow);
    }
    d = min(d, .96 - r); // the rim, over the last wreath's edge
    return d;
  }
  // The ribs alone, to read their slope.
  float rib(vec2 p) {
    float r = length(p), d = min(min(abs(r - ${CENTER.toFixed(4)}) - .016, abs(r - ${(CENTER * 0.82).toFixed(4)}) - .007), .96 - r);
    ${RINGS.map((k, i) => `d = min(d, ribs(p, r, ${k.in.toFixed(4)}, ${k.out.toFixed(4)}, ${k.at.toFixed(4)}, ${k.n.toFixed(1)}, ${(k.seat / 2).toFixed(4)}, uRot[${i}]));`).join('\n    ')}
    return d;
  }
  void main() {
    float r = length(vP);
    if (r > 1.045) discard;
    vec3 glass; float open;
    float d = stone(vP, glass, open);
    // Carved edges: each rib slopes away from its middle.
    vec2 g = vec2(rib(vP + vec2(.003, 0.)) - rib(vP - vec2(.003, 0.)), rib(vP + vec2(0., .003)) - rib(vP - vec2(0., .003)));
    if (r > .966) g = vP * (smoothstep(.985, 1.03, r) - smoothstep(.99, .966, r)); // the rim is a rounded moulding
    float slope = r > .966 ? length(g) : smoothstep(-.014, -.002, d);
    vec3 n = normalize(vec3(g / max(length(g), 1e-5) * slope, .6));
    float grain = vnoise(vP * 90.) * .5 + vnoise(vP * 23.) * .5;
    float light = max(dot(n, normalize(vec3(-.5, .65, .6))), 0.);
    vec3 rock = (r > .966 ? .72 : 1.) * mix(vec3(.13, .11, .09), vec3(.62, .54, .42), light) * (.72 + .45 * grain);
    float sun = exp(-dot(vP - uSun, vP - uSun) * 1.6);
    float flicker = .92 + .08 * sin(uTime * .9 + vP.x * 3.);
    vec3 lit = glass * open * (.62 + 1.1 * sun) * flicker * (.86 + .28 * vnoise(vP * 34.));
    lit += glass * glass * sun * open * .7;
    float stoneness = smoothstep(uPixel * .7, -uPixel * .7, d);
    rock += lit * .18 + rock * sun * .3;
    vec3 col = mix(lit, rock, stoneness);
    col *= 1. - smoothstep(1.0, 1.045, r) * .7;
    col = pow(max(col, 0.), vec3(2.2)); // mixed as seen, handed over as light
    gl_FragColor = vec4(col, smoothstep(1.045, 1.045 - uPixel * 2., r));
    #include <colorspace_fragment>
  }`;

/* Coloured light falling out of the window into the room. */
const raysFragment = /* glsl */ `
  uniform float uTime; uniform float uShow; uniform vec2 uSun; varying vec2 vP;
  ${noise}
  void main() {
    vec2 p = vP - uSun * .25; float r = length(vP); float a = atan(p.y, p.x);
    // Read round a circle, so the light has no seam where the angle starts over.
    vec2 c0 = vec2(cos(a), sin(a));
    float streak = vnoise(c0 * 4.5 + 20. + uTime * .05) * .6 + vnoise(c0 * 12. + 40. - uTime * .07) * .4;
    float fall = exp(-max(r - .95, 0.) * 2.6) * smoothstep(.86, 1.04, r) * smoothstep(2.6, 1.5, r);
    vec3 c = mix(mix(vec3(.16, .3, .9), vec3(.95, .55, .16), .5 + .5 * sin(a * 3. + .4)), vec3(.75, .14, .16), smoothstep(.1, .9, sin(a * 2. - 1.)));
    gl_FragColor = vec4(c, streak * streak * fall * .62 * uShow);
  }`;

const seatFragment = /* glsl */ `
  uniform sampler2D map; uniform float uLit; uniform float uShow; varying vec2 vP;
  void main() {
    vec4 t = texture2D(map, vP + .5);
    float l = .8 + uLit * .3;
    gl_FragColor = vec4(t.rgb * l, t.a * uShow);
    #include <colorspace_fragment>
  }`;

export interface RoseHandle { dispose: () => void; feature: (id: string) => void }

export function mountRose(canvas: HTMLCanvasElement, civs: WindowCiv[], opts: {
  onHover: (civ: WindowCiv | null, x: number, y: number) => void; onPick: (civ: WindowCiv) => void; onReady: () => void;
}): RoseHandle {
  const still = reduced();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  const group = new THREE.Group();
  scene.add(group);

  const uniforms = { uTime: { value: 0 }, uShow: { value: still ? 1 : 0 }, uRot: { value: [0, 0, 0] }, uSun: { value: new THREE.Vector2(-0.3, 0.35) }, uPixel: { value: 0.004 } };
  const disc = new THREE.PlaneGeometry(2.1, 2.1);
  const windowMat = new THREE.ShaderMaterial({ uniforms, vertexShader: quad, fragmentShader: windowFragment, transparent: true, depthWrite: false });
  const windowMesh = new THREE.Mesh(disc, windowMat);
  const rays = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 5.4), new THREE.ShaderMaterial({ uniforms, vertexShader: quad, fragmentShader: raysFragment, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  rays.position.z = 0.06; rays.renderOrder = 3;
  group.add(windowMesh, rays);

  const seatGeo = new THREE.PlaneGeometry(1, 1);
  const textures: THREE.Texture[] = [];
  const texture = (url: string) => {
    const t = loader.load(url, () => { if (still) draw(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    textures.push(t);
    return t;
  };
  const seatMat = (map: THREE.Texture) => new THREE.ShaderMaterial({ uniforms: { map: { value: map }, uLit: { value: 0 }, uShow: { value: still ? 1 : 0 } }, vertexShader: quad, fragmentShader: seatFragment, transparent: true, depthWrite: false });
  const seats = civs.map((c, i) => {
    const s = seatOf(i);
    const mesh = new THREE.Mesh(seatGeo, seatMat(texture(c.emblem)));
    mesh.renderOrder = 2;
    group.add(mesh);
    return { c, ...s, mesh, lit: 0 };
  });
  const center = new THREE.Mesh(seatGeo, seatMat(seats[0].mesh.material.uniforms.map.value));
  center.position.z = 0.03; center.renderOrder = 2;
  group.add(center);
  let featured = 0, swap = 1;

  const rot = [0, 0, 0];
  let spin = 0, vel = 0, hover = -1, px = 0, py = 0, cx = 0, cy = 0, born = 0;
  const place = () => {
    // Neighbouring wreaths turn against each other; the shields stay upright.
    RINGS.forEach((r, k) => { rot[k] = spin * r.turn; });
    uniforms.uRot.value = [...rot];
    for (const [i, s] of seats.entries()) {
      const a = s.angle + rot[s.ring], big = 1 + s.lit * 0.24;
      s.mesh.position.set(Math.sin(a) * s.at, Math.cos(a) * s.at, 0.02 + s.lit * 0.05);
      s.mesh.scale.setScalar(s.seat * SIZE * big);
      s.mesh.renderOrder = i === hover ? 4 : 2;
    }
    center.scale.setScalar(CENTER * 1.42 * (0.9 + 0.1 * swap));
  };
  const draw = () => { place(); renderer.render(scene, camera); };
  const frame = (t: number, dt: number) => {
    born += dt;
    uniforms.uTime.value = t;
    uniforms.uShow.value = Math.min(1, born / 1.7);
    if (!dragging) { spin += (0.022 + vel) * dt; vel *= Math.max(0, 1 - dt * 1.6); }
    for (const [i, s] of seats.entries()) {
      s.lit += ((i === hover ? 1 : 0) - s.lit) * Math.min(1, dt * 9);
      const m = s.mesh.material.uniforms;
      const d = (s.mesh.position.x - uniforms.uSun.value.x) ** 2 + (s.mesh.position.y - uniforms.uSun.value.y) ** 2;
      m.uLit.value = s.lit * 0.8 + 0.75 * Math.exp(-d * 1.8);
      m.uShow.value = Math.min(1, Math.max(0, (born - 0.35 - s.ring * 0.3) / 0.6));
    }
    swap = Math.min(1, swap + dt * 2.4);
    center.material.uniforms.uShow.value = swap * Math.min(1, born / 0.8);
    center.material.uniforms.uLit.value = 0.62;
    cx += (px - cx) * Math.min(1, dt * 2.5); cy += (py - cy) * Math.min(1, dt * 2.5);
    group.rotation.set(-cy * 0.1, cx * 0.14, 0);
    uniforms.uSun.value.set(Math.sin(t * 0.17) * 0.5 + cx * 0.35, Math.cos(t * 0.13) * 0.42 + cy * 0.3);
    draw();
  };

  let raf = 0, last = 0, visible = true, dead = false;
  const loop = (now: number) => {
    raf = 0;
    if (dead || !visible || document.hidden) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    frame(now / 1000, dt);
    raf = requestAnimationFrame(loop);
  };
  const start = () => { if (!still && !raf && !dead && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(loop); } };
  const resize = () => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // The whole window with a little room for its light, whatever the shape of the space.
    const need = 1.45, half = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 0, need / half / Math.min(1, camera.aspect));
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    uniforms.uPixel.value = (2 * need) / Math.min(w, h) / Math.min(window.devicePixelRatio || 1, 2) * 1.1;
    if (still) { seats.forEach((s) => { s.mesh.material.uniforms.uLit.value = 0.35; }); center.material.uniforms.uLit.value = 0.62; draw(); }
  };
  const ro = new ResizeObserver(resize); ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; start(); }); io.observe(canvas);
  document.addEventListener('visibilitychange', start);

  /* ---------- pointer ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), flat = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), at = new THREE.Vector3();
  const local = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(flat, at) ? at : null;
  };
  const find = (e: PointerEvent): number => {
    const p = local(e);
    if (!p) return -1;
    if (Math.hypot(p.x, p.y) < CENTER) return -2;
    let best = -1, near = 9;
    seats.forEach((s, i) => { const d = Math.hypot(p.x - s.mesh.position.x, p.y - s.mesh.position.y); if (d < near && d < s.seat * 0.62) { near = d; best = i; } });
    return best;
  };
  let dragging = false, moved = 0, lastA = 0, lastT = 0, grip = 1;
  const down = (e: PointerEvent) => {
    const p = local(e);
    if (!p) return;
    dragging = true; moved = 0; vel = 0; lastA = Math.atan2(p.x, p.y); lastT = performance.now();
    const r = Math.hypot(p.x, p.y);
    grip = (RINGS.find((x) => r >= x.in && r < x.out) ?? RINGS[2]).turn;
  };
  const move = (e: PointerEvent) => {
    px = (e.clientX / innerWidth - 0.5) * 2; py = -(e.clientY / innerHeight - 0.5) * 2;
    if (dragging) {
      const p = local(e);
      if (!p) return;
      const a = Math.atan2(p.x, p.y);
      let d = a - lastA;
      if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
      const now = performance.now();
      spin += d / grip; moved += Math.abs(d);
      vel = Math.max(-2, Math.min(2, d / grip / Math.max(0.016, (now - lastT) / 1000)));
      lastA = a; lastT = now;
      if (still) draw();
    }
    if (e.pointerType === 'mouse' && e.target === canvas) {
      const i = find(e);
      hover = Math.max(-1, i);
      canvas.style.cursor = i !== -1 ? 'pointer' : 'grab';
      opts.onHover(i >= 0 ? civs[i] : null, e.clientX, e.clientY);
    }
  };
  const up = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (moved < 0.03 && e.target === canvas) { const i = find(e); if (i !== -1) opts.onPick(i === -2 ? civs[featured] : civs[i]); }
  };
  const leave = () => { hover = -1; opts.onHover(null, 0, 0); };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerleave', leave);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);

  resize(); start(); opts.onReady();
  return {
    feature: (id) => {
      const i = civs.findIndex((c) => c.id === id);
      if (i < 0 || i === featured) return;
      featured = i; swap = still ? 1 : 0;
      center.material.uniforms.map.value = seats[i].mesh.material.uniforms.map.value;
      if (still) draw();
    },
    dispose: () => {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', start);
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      textures.forEach((t) => t.dispose());
      seats.forEach((s) => s.mesh.material.dispose());
      center.material.dispose(); windowMat.dispose(); rays.material.dispose(); rays.geometry.dispose(); disc.dispose(); seatGeo.dispose();
      renderer.dispose();
    },
  };
}
