// Captions: a light line, then one heavy line. Letters rise in on the spoken word.
import {clamp, lerp, ease, ramp} from './time.js';

const FONT = 'Film';
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));

const plain = s => s.toLowerCase().replace(/[‘’]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');

/**
 * lines: ['nothing is allowed to *disappear*', {text: '*disappear*', at: 12.5}, ...] in the order they are spoken.
 * words: [{w, s, e}, ...], everything that is said.
 * Captions may leave out any words, or whole sentences. Each line is timed by the closest run of matching
 * words after the previous line. `at` skips ahead to a second, for when a phrase is said more than once.
 */
export function buildPages(lines, words) {
  let from = 0;
  const pages = lines.map(line => {
    const {text, at = 0} = typeof line === 'string' ? {text: line} : line, list = []; let heavy = false;
    for (const raw of text.trim().split(/\s+/)) {
      if (raw.startsWith('*')) heavy = true;
      list.push({text: raw.replace(/\*/g, ''), heavy});
      if (/\*[^\p{L}\p{N}]*$/u.test(raw)) heavy = false;
    }
    const want = list.map(w => plain(w.text)); let best;
    for (let i = from; i < words.length; i++) {
      if (words[i].s < at || plain(words[i].w) !== want[0]) continue;
      const hit = [i];
      for (let k = i + 1; k < words.length && hit.length < want.length; k++) if (plain(words[k].w) === want[hit.length]) hit.push(k);
      if (hit.length === want.length && (!best || hit.at(-1) - i < best.at(-1) - best[0])) best = hit;
    }
    if (!best) throw new Error(`Caption "${text}" is not spoken after ${(at || words[from]?.s || 0).toFixed(1)}s. Caption words must be in words.json, spelled the same and in the same order.`);
    list.forEach((w, k) => { w.s = words[best[k]].s; w.e = words[best[k]].e; }); from = best.at(-1) + 1;
    return {start: list[0].s, last: list.at(-1).e, light: list.filter(w => !w.heavy), heavy: list.filter(w => w.heavy)};
  });
  pages.forEach((p, k) => { p.end = Math.min(p.last + .6, pages[k + 1] ? pages[k + 1].start - .04 : Infinity); });
  return pages;
}

function drawLine(c, ws, t, y, size, weight, color, out, tracking, W) {
  if (!ws.length) return;
  c.font = `${weight} ${size}px ${FONT}`; c.letterSpacing = `${tracking * size}px`;
  const gap = size * .24, widths = ws.map(w => c.measureText(w.text).width);
  const sum = widths.reduce((a, b) => a + b, 0) + gap * (ws.length - 1), k = Math.min(1, W * .84 / sum);
  c.save(); c.translate(W / 2, y); c.scale(k, k);
  let x = -sum / 2;
  ws.forEach((w, wi) => {
    [...w.text].forEach((ch, ci) => {
      const a = w.s - .07 + ci * .022, up = ramp(t, a, a + .34, ease.out), alpha = ramp(t, a, a + .16, ease.lin) * (1 - out);
      if (alpha < .004) return;
      const blur = (1 - up) * 7 + out * 9;
      c.save(); c.globalAlpha = alpha; c.fillStyle = `rgb(${color})`; c.filter = blur > .3 ? `blur(${blur.toFixed(1)}px)` : 'none';
      c.translate(x + c.measureText(w.text.slice(0, ci)).width, (1 - up) * size * .62 - out * 14); c.rotate((1 - up) * .12); c.fillText(ch, 0, 0); c.restore();
    });
    x += widths[wi] + gap;
  });
  c.restore();
}

/** bright: 0 on a dark picture, 1 on a light one */
export function drawCaptions(c, t, pages, {bright = 0, brand, W, H}) {
  const paper = rgb(brand.paper), ink = rgb(brand.ink), b = clamp(bright), color = paper.map((v, i) => Math.round(lerp(v, ink[i], b)));
  const floor = Math.max(0, ...pages.map(p => ramp(t, p.start - .5, p.start) * (1 - ramp(t, p.end, p.end + .5))));
  if (floor > .004) { // a soft floor so words stay readable, only while there are words
    const under = b > .5 ? paper : ink.map(v => v * .3), top = H * .59, g = c.createLinearGradient(0, top, 0, H);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(${under.map(Math.round)},${(.66 * ease.io(clamp(i / 8 * 2.4)) * Math.abs(1 - 2 * b) * floor).toFixed(3)})`);
    c.fillStyle = g; c.fillRect(0, top, W, H - top);
  }
  for (const p of pages) {
    if (t < p.start - .1 || t > p.end + .1) continue;
    const out = ramp(t, p.end - .12, p.end + .1), both = p.light.length && p.heavy.length, y = H * .746;
    drawLine(c, p.light, t, both ? y - 52 : y, 60, 400, color, out, -.035, W);
    drawLine(c, p.heavy, t, both ? y + 38 : y + 10, 92, 700, color, out, -.05, W);
  }
  if (brand.handle) { c.save(); c.globalAlpha = .62; c.fillStyle = `rgb(${color})`; c.font = `500 25px ${FONT}`; c.letterSpacing = '0px'; c.fillText(brand.handle, 64, H * .123); c.restore(); }
}
