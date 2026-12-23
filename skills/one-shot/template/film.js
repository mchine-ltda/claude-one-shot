// STARTER FILM: 12 seconds, no cuts, and the last frame is the first frame.
//
// The rule: nothing is allowed to disappear. It has to become something else.
//   a glass card  →  a window  →  you are inside  →  dust becomes a word  →  the word becomes the next card
// The new card stands exactly where the first one did, one world further in. That is why it loops.
import {T, W, H, camera, film, softboxes, slab, roundedRect, wordPoints, portalMaterial, path, ramp, pulse, ease, lerp, clamp, rnd} from 'one-shot';

const DURATION = 12;
const INK = '#141414', PAPER = '#f4f3ee', ACCENT = '#ff5a36';
const STEP = 9;                 // distance from the first card to the next
const CW = 1.0, CH = 1.6;       // card size

/* ───── worlds ───── */
const light = softboxes([[-5, 1.5, 1.5, 1.2, 7, 18], [5, 2, -1, 1.4, 7, 14], [0, 6, 1, 6, 1, 6], [2.2, -1, 6, .5, 5, 2.4], [0, -5, 2, 5, .5, 1.5]], .012);
const outside = new T.Scene(), inside = new T.Scene();
for (const s of [outside, inside]) { s.background = new T.Color('#070707'); s.environment = light; }

/* ───── the card (one in each world) ───── */
const metal = () => new T.MeshPhysicalMaterial({color: '#b9b6bb', metalness: 1, roughness: .22, clearcoat: .6, clearcoatRoughness: .2});
function card(scene, z, glassMaterial) {
  const g = new T.Group(); g.position.z = z; scene.add(g);
  const body = new T.Shape(roundedRect(CW, CH, .12).getPoints(24)); body.holes.push(new T.Path(roundedRect(CW - .05, CH - .05, .1).getPoints(24)));
  const frame = new T.Mesh(new T.ExtrudeGeometry(body, {depth: .06, bevelEnabled: true, bevelThickness: .008, bevelSize: .008, bevelSegments: 4}), metal()); frame.position.z = -.04; g.add(frame);
  const glass = new T.Mesh(new T.ShapeGeometry(roundedRect(CW - .05, CH - .05, .1), 24), glassMaterial); g.add(glass);
  const shine = new T.Mesh(glass.geometry, new T.MeshPhysicalMaterial({color: '#000', roughness: .16, envMap: light, transparent: true, blending: T.AdditiveBlending, depthWrite: false})); shine.position.z = .004; g.add(shine);
  return {g, frame, glass, shine};
}
const windowGlass = portalMaterial('#050505'), solidGlass = new T.MeshBasicMaterial({color: '#050505'});
const first = card(outside, 0, windowGlass), next = card(inside, -STEP, solidGlass);

/* ───── the dot: the one thing the eye can follow all the way through ───── */
const reveal = new T.Plane(new T.Vector3(0, 1, 0), 0);                          // the next card is uncovered from the top down
for (const m of [next.frame, next.glass, next.shine]) m.material.clippingPlanes = [reveal];

const dotMaterial = new T.MeshBasicMaterial({color: new T.Color(ACCENT).multiplyScalar(1.3)});
const dots = [outside, inside].map(s => { const m = new T.Mesh(new T.SphereGeometry(1, 40, 28), dotMaterial), l = new T.PointLight(ACCENT, .7, 4); s.add(m, l); return {m, l}; });
const WORD_Z = -STEP * .5, WORD_H = .33;
const letters = wordPoints('fılm', WORD_H, .0133);   // dotless ı: the dot is the dot
const xs = letters.map(p => p[0]).sort((a, b) => a - b);
const iX = (() => { // centre of the ı: the first gap-to-gap column group after the f
  const groups = []; let a = xs[0], b = xs[0]; for (const x of xs) { if (x - b > .02) { groups.push([a, b]); a = x; } b = x; } groups.push([a, b]); const g = groups[1] ?? groups[0]; return (g[0] + g[1]) / 2; })();
const dotPath = path([ // t, x, y, z, radius
  [0, 0, 0, .05, .06], [1.6, 0, 0, .05, .06], [3.4, 0, .1, WORD_Z + 1.2, .06], [4.9, iX, .5, WORD_Z, .06], [5.6, iX, WORD_H / 2 + .055, WORD_Z, .05], [6.9, iX, WORD_H / 2 + .055, WORD_Z, .05], [8.6, 0, 0, -STEP + .05, .06], [12, 0, 0, -STEP + .05, .06]]);

/* ───── the cubes: dust → word → card ───── */
const LAYERS = 3, COLS = Math.ceil(Math.sqrt(letters.length * LAYERS * (CW / CH))), ROWS = Math.ceil(letters.length * LAYERS / COLS), N = COLS * ROWS;
const cubes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshPhysicalMaterial({color: '#d8d6d2', metalness: .35, roughness: .38}), N); cubes.frustumCulled = false; inside.add(cubes);
const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3();
const key = new T.DirectionalLight('#fff', 1.6); inside.add(key, key.target); key.target.position.z = WORD_Z;

const cameraPath = path([ // t, x, y, z, how far it looks to the side
  [0, .95, .22, 3.7, 0], [1.2, .7, .16, 3.45, 0], [3.1, 0, 0, .35, 0], [4.6, -.35, .05, -1.55, 0], [6.6, .35, .02, -1.75, 0], [7.4, .3, .03, -1.95, 0], [9.6, .6, .14, -STEP + 3.95, 0], [12, .95, .22, -STEP + 3.7, 0]]);
const aim = path([[0, 0], [2.6, 0], [4.4, WORD_Z], [6.9, WORD_Z], [8.7, -STEP], [12, -STEP]]);

function world(t, jitter) {
  const [x, y, z] = cameraPath(t); camera.position.set(x, y, z);
  const target = aim(t)[0]; camera.lookAt(0, 0, Math.min(target, z - 1.2));

  windowGlass.uniforms.open.value = ramp(t, 1.0, 2.2);
  const [dx, dy, dz, r] = dotPath(t);
  dots.forEach(({m, l}, i) => { m.position.set(dx, dy, dz); m.scale.setScalar(r); l.position.set(dx, dy, dz); l.intensity = .7 - .62 * pulse(t, 7.6, 8.4, 9, 9.9); });
  dots[0].m.visible = dz > 0; dots[0].l.intensity *= 1 - ramp(t, 1.7, 2.3);  // through the glass it is the inside dot you see

  key.position.set(-1.5 + jitter.a * .3, 2.5, WORD_Z + 2.5 + jitter.b * .3); key.intensity = 2.3 * pulse(t, 3, 4.6, 8.2, 9.8);

  const sweep = lerp(CH / 2 + .1, -CH / 2 - .1, ramp(t, 8.8, 10)); reveal.constant = -sweep; next.g.visible = t > 8.6;
  const turn = .35 * Math.sin(t / DURATION * Math.PI * 2);                                               // the light sways once per loop
  for (const s of [outside, inside]) s.environmentRotation.y = turn;
  for (const c of [first, next]) c.shine.material.envMapRotation.y = turn;
  first.shine.material.opacity = 1 - ramp(t, 1.0, 2.2);

  // every cube has three homes. It is always on its way from one to the next, never switched on or off.
  for (let i = 0; i < N; i++) {
    const [lx, ly] = letters[i % letters.length], layer = Math.floor(i / letters.length) % LAYERS, a = rnd(i), b = rnd(i + 9000), c = rnd(i + 18000);
    const gather = ramp(t, 3.3 + a * .9 + (lx + .6) * .3, 4.7 + a * .7 + (lx + .6) * .3), leave = ramp(t, 6.8 + b * .5 + (lx + .6) * .25, 8.3 + b * .4 + (lx + .6) * .25);
    const angle = a * 6.283 + t * .12, far = 1.1 + b * 2.2;                                           // home 1: dust
    const col = i % COLS, row = Math.floor(i / COLS), px = ((col + .5) / COLS - .5) * (CW - .02), py = ((row + .5) / ROWS - .5) * (CH - .02); // home 3: the card
    const swirl = Math.sin(leave * Math.PI) * .32;
    _p.set(
      lerp(lerp(Math.cos(angle) * far, lx, gather), px, leave) + Math.cos(c * 6.283 + leave * 4) * swirl,
      lerp(lerp(Math.sin(angle) * far, ly, gather), py, leave) + Math.sin(c * 6.283 + leave * 4) * swirl,
      lerp(lerp(WORD_Z - 2.5 + c * 5, WORD_Z + (layer - 1) * .0133, gather), -STEP - .02, leave));
    const spin = 1 - Math.max(pulse(gather, 0, 1, 2, 3, ease.lin) * (1 - Math.sin(leave * Math.PI)), 0);
    _e.set(spin * (a * 6 + t), spin * (b * 6 + t * .7), 0); _q.setFromEuler(_e);
    const settle = clamp((sweep - py) / .05 + 1);                                           // each cube gives way to the finished card
    const size = lerp(lerp(.011, .0126, gather), CW / COLS, leave) * Math.max(settle, 1e-4);
    _s.set(size, lerp(size, CH / ROWS * Math.max(settle, 1e-4), leave), lerp(size, .02, leave)); cubes.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  cubes.instanceMatrix.needsUpdate = true; cubes.visible = t < 10.2;


  const through = z < .03;                                                       // which side of the glass is the lens on?
  return {scene: through ? inside : outside, portal: through ? null : inside, focus: Math.max(.4, z - (t < 2.4 ? 0 : t < 7.6 ? WORD_Z : -STEP)), aperture: .012};
}

await film({
  duration: DURATION,
  brand: {ink: INK, paper: PAPER, accent: ACCENT, handle: ''},
  captions: ['nothing is allowed to *disappear*', 'it has to *become*', '*something else*'],
  samples: t => (t > 1.8 && t < 4) || (t > 7 && t < 9.4) ? 28 : 16,
  world,
});
