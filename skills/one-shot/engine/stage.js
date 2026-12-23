// The stage: renderer, lens, film stock. A film is one function of time; this turns it into frames.
import * as T from 'three';
import {TTFLoader} from 'three/addons/loaders/TTFLoader.js';
import {Font} from 'three/addons/loaders/FontLoader.js';
import {clamp, lerp} from './time.js';
import {buildPages, drawCaptions} from './captions.js';
export {T};
export * from './time.js';

export const W = 1080, H = 1920;
export const renderer = new T.WebGLRenderer({antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance'});
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
renderer.localClippingEnabled = true; renderer.toneMapping = T.NoToneMapping; renderer.outputColorSpace = T.LinearSRGBColorSpace;
export const camera = new T.PerspectiveCamera(35, W / H, .03, 120);

for (const w of [400, 500, 700]) await document.fonts.load(`${w} 40px Film`);
const typeface = new Font(await new TTFLoader().loadAsync('/engine/fonts/Geist-700.ttf'));

/* ───────── light ───────── */
const pmrem = new T.PMREMGenerator(renderer);
/** Studio light made of glowing panels: [x, y, z, width, height, brightness]. Use as scene.environment. */
export function softboxes(list, ambient = 0) {
  const s = new T.Scene(); s.background = new T.Color(ambient, ambient, ambient);
  for (const [x, y, z, w, h, k] of list) {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(k, k, k), side: T.DoubleSide}));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  }
  return pmrem.fromScene(s, .012).texture;
}

/* ───────── shapes ───────── */
export function roundedRect(w, h, r) {
  const s = new T.Shape(), x = w / 2, y = h / 2, P = Math.PI; r = Math.min(r, x, y);
  s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -P / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, P / 2);
  s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, P / 2, P); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, P, P * 1.5); return s;
}
/** a solid rounded slab with soft edges: phones, cards, doors, tiles */
export function slab(w, h, r, depth, bevel) {
  const g = new T.ExtrudeGeometry(roundedRect(w - 2 * bevel, h - 2 * bevel, r - bevel), {depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5, curveSegments: 24});
  g.translate(0, 0, -(depth - 2 * bevel) / 2); return g;
}
/** Points filling a word, centred on 0,0, as [x, y]. Build things out of a word, or a word out of things. */
export function wordPoints(word, height, step) {
  const shapes = typeface.generateShapes(word, 1), polys = shapes.map(s => ({out: s.getPoints(12), holes: s.holes.map(h => h.getPoints(12))}));
  const box = new T.Box2(); polys.forEach(p => p.out.forEach(v => box.expandByPoint(v)));
  const k = height / (box.max.y - box.min.y), cx = (box.max.x + box.min.x) / 2, cy = (box.max.y + box.min.y) / 2, d = step / k, pts = [];
  const inside = (poly, x, y) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c; } return c; };
  for (let y = box.min.y + d / 2; y < box.max.y; y += d) for (let x = box.min.x + d / 2; x < box.max.x; x += d)
    if (polys.some(p => inside(p.out, x, y) && !p.holes.some(h => inside(h, x, y)))) pts.push([(x - cx) * k, (y - cy) * k]);
  return pts;
}

/* ───────── portals: a surface that is a window into another scene ───────── */
const rt = {type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter};
const rtPortal = new T.WebGLRenderTarget(W, H, rt);
/** Material for a window. open: 0 = plain surface, 1 = you see the other scene. Fly through once open is 1. */
export function portalMaterial(color = '#050505') {
  return new T.ShaderMaterial({
    uniforms: {view: {value: rtPortal.texture}, open: {value: 0}, base: {value: new T.Color(color)}, res: {value: new T.Vector2(W, H)}},
    vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D view;uniform float open;uniform vec3 base;uniform vec2 res;void main(){gl_FragColor=vec4(mix(base,texture2D(view,gl_FragCoord.xy/res).rgb,open),1.);}',
  });
}

/* ───────── film stock: collect samples, bloom, tone, grain ───────── */
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)), qs = new T.Scene(), qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const rtSample = new T.WebGLRenderTarget(W, H, rt), rtSum = new T.WebGLRenderTarget(W, H, {type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false});
const shader = (uniforms, body, extra = {}) => new T.ShaderMaterial({uniforms, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `varying vec2 v;${body}`, depthTest: false, depthWrite: false, ...extra});
const mSum = shader({t: {value: rtSample.texture}, k: {value: 1}}, 'uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(min(texture2D(t,v).rgb,vec3(12.))*k,1.);}', {blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendEquation: T.AddEquation});
const downs = [2, 4, 8, 16, 32].map(d => new T.WebGLRenderTarget(Math.ceil(W / d), Math.ceil(H / d), {...rt, depthBuffer: false})), ups = downs.map(d => d.clone());
const blur = 'vec3 soft(sampler2D s,vec2 p){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)c+=texture2D(s,v+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.);return c/16.;}';
const mDown = shader({t: {value: null}, p: {value: new T.Vector2()}, th: {value: 0}}, `uniform sampler2D t;uniform vec2 p;uniform float th;${blur}void main(){vec3 c=soft(t,p);float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*(th>0.?smoothstep(th,th+.5,l):1.),1.);}`);
const mUp = shader({t: {value: null}, b: {value: null}, p: {value: new T.Vector2()}}, `uniform sampler2D t;uniform sampler2D b;uniform vec2 p;${blur}void main(){gl_FragColor=vec4(texture2D(t,v).rgb+soft(b,p),1.);}`);
const mOut = shader({t: {value: rtSum.texture}, b: {value: ups[0].texture}, bloom: {value: .1}, vig: {value: 1}, seed: {value: 0}}, `uniform sampler2D t;uniform sampler2D b;uniform float bloom;uniform float vig;uniform float seed;
float h(vec2 p){p=fract(p*vec2(123.34,456.21)+seed);p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){vec3 c=texture2D(t,v).rgb+texture2D(b,v).rgb*bloom;vec2 q=v-.5;c*=1.-vig*.55*smoothstep(.25,.85,length(q*vec2(.9,1.)));c=max(c,0.);
c=mix(c,.72+.28*(1.-exp(-(c-.72)/.28)),step(.72,c));c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));
c+=(h(gl_FragCoord.xy)+h(gl_FragCoord.xy+7.)-1.)*.016;gl_FragColor=vec4(c,1.);}`);
const pass = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(qs, qc); };
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; document.body.append(canvas); const ctx = canvas.getContext('2d');

/**
 * Register the film.
 *   duration   seconds            fps       default 30
 *   brand      {ink, paper, accent, handle}
 *   captions   ['light words *heavy words*', ...], timed by words.json. They may skip words
 *   samples    number or t => number. Looks per frame: 16 is normal, 28 for fast moves, 56 for violent ones
 *   look       t => ({bright, bloom, vignette})
 *   world      (t, jitter) => ({scene, portal, focus, aperture}). Pose everything, including `camera`.
 *              jitter.a … jitter.d are 0..1 and change per sample: wobble a light by them for soft shadows.
 */
export async function film({duration, fps = 30, brand, captions = [], samples = 16, look = () => ({}), world, overlay}) {
  brand = {ink: '#141414', paper: '#f4f3ee', accent: '#ffffff', handle: '', ...brand};
  let pages = [];
  if (captions.length) { const r = await fetch('/words.json'); if (!r.ok) throw new Error('This film has captions but no words.json'); pages = buildPages(captions, await r.json()); }
  const quality = typeof samples === 'function' ? samples : () => samples, shutter = .58 / fps;

  function frame(t, n) {
    const N = n || quality(t);
    renderer.autoClear = false; renderer.setRenderTarget(rtSum); renderer.setClearColor(0, 0); renderer.clear();
    for (let i = 0; i < N; i++) {
      const j = {a: halton(i + 1, 2), b: halton(i + 1, 3), c: halton(i + 1, 5), d: halton(i + 1, 7)};
      const w = world(t + shutter * ((i + .5) / N - .5), j), focus = w.focus ?? 3, r = (w.aperture ?? 0) * Math.sqrt(j.a), an = j.b * Math.PI * 2, dx = Math.cos(an) * r, dy = Math.sin(an) * r;
      camera.translateX(dx); camera.translateY(dy); camera.setViewOffset(W, H, j.c - .5, j.d - .5, W, H); camera.updateProjectionMatrix();
      const e = camera.projectionMatrix.elements; e[8] -= dx / focus * e[0]; e[9] -= dy / focus * e[5]; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); camera.updateMatrixWorld();
      renderer.autoClear = true;
      if (w.portal) { renderer.setRenderTarget(rtPortal); renderer.render(w.portal, camera); }
      renderer.setRenderTarget(rtSample); renderer.render(w.scene, camera);
      renderer.autoClear = false; mSum.uniforms.k.value = 1 / N; pass(mSum, rtSum);
    }
    let src = rtSum;
    downs.forEach((d, i) => { const u = mDown.uniforms; u.t.value = src.texture; u.p.value.set(1 / src.width, 1 / src.height); u.th.value = i ? 0 : .62; pass(mDown, d); src = d; });
    for (let i = downs.length - 1; i >= 0; i--) { const u = mUp.uniforms, b = i === downs.length - 1 ? downs[i] : ups[i + 1]; u.t.value = downs[i].texture; u.b.value = b.texture; u.p.value.set(1 / b.width, 1 / b.height); pass(mUp, ups[i]); }
    const l = look(t), bright = l.bright ?? 0, u = mOut.uniforms;
    u.bloom.value = l.bloom ?? lerp(.13, .03, clamp(bright)); u.vig.value = l.vignette ?? lerp(1, .35, clamp(bright)); u.seed.value = Math.round(t * fps) % 97 / 97;
    renderer.setRenderTarget(null); quad.material = mOut; renderer.render(qs, qc);
    ctx.filter = 'none'; ctx.globalAlpha = 1; ctx.drawImage(renderer.domElement, 0, 0);
    ctx.save(); drawCaptions(ctx, t, pages, {bright, brand, W, H}); ctx.restore();
    if (overlay) { ctx.save(); overlay(ctx, t); ctx.restore(); }
  }
  const send = async q => { const b = await new Promise(r => canvas.toBlob(r, 'image/jpeg', q)); const r = await fetch('/frame', {method: 'POST', body: b}); if (!r.ok) throw new Error('Renderer stopped accepting frames'); };
  window.film = {
    duration, fps, frames: Math.round(duration * fps),
    async stills(times, n) { for (const t of times) { frame(t, n); await send(.94); } },
    async range(from, to, n) { for (let i = from; i < to; i++) { frame(i / fps, n); await send(.97); } },
  };
}
