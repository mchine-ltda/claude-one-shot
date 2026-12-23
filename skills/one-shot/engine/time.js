// Time helpers. Everything on screen should come out of these: same t in, same picture out.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const ease = {
  lin: u => u,
  io: u => u * u * u * (u * (6 * u - 15) + 10),          // default: slow, fast, slow
  in: u => u * u * u,                                     // falling, being pulled
  out: u => 1 - (1 - u) ** 3,                             // arriving
  back: u => 1 + 2.9 * (u - 1) ** 3 + 1.9 * (u - 1) ** 2, // arrives a touch too far, returns
  spring: u => u >= 1 ? 1 : 1 - Math.exp(-6.5 * u) * Math.cos(9.5 * u),
};
/** 0 → 1 between seconds a and b */
export const ramp = (t, a, b, e = ease.io) => e(clamp((t - a) / (b - a)));
/** 0 → 1 between a and b, then back to 0 between c and d */
export const pulse = (t, a, b, c, d, e = ease.io) => ramp(t, a, b, e) * (1 - ramp(t, c, d, e));
/** repeatable random number for an index. Never use Math.random() in a film */
export const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/**
 * Smooth path through keys [[seconds, x, y, ...], ...]. Monotone cubic: speed never jumps, values never
 * overshoot. By default it starts and ends at rest.
 */
export function path(keys) {
  const n = keys.length, D = keys[0].length - 1, m = [];
  for (let d = 0; d < D; d++) {
    const s = [], g = [];
    for (let i = 0; i < n - 1; i++) s.push((keys[i + 1][d + 1] - keys[i][d + 1]) / (keys[i + 1][0] - keys[i][0]));
    g[0] = g[n - 1] = 0;
    for (let i = 1; i < n - 1; i++) {
      if (s[i - 1] * s[i] <= 0) { g[i] = 0; continue; }
      const h0 = keys[i][0] - keys[i - 1][0], h1 = keys[i + 1][0] - keys[i][0], w1 = 2 * h1 + h0, w2 = h1 + 2 * h0;
      g[i] = (w1 + w2) / (w1 / s[i - 1] + w2 / s[i]);
    }
    m.push(g);
  }
  return t => {
    if (t <= keys[0][0]) return keys[0].slice(1);
    if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h, u2 = u * u, u3 = u2 * u, o = [];
    for (let d = 0; d < D; d++) o.push((2 * u3 - 3 * u2 + 1) * keys[i][d + 1] + (u3 - 2 * u2 + u) * h * m[d][i] + (-2 * u3 + 3 * u2) * keys[i + 1][d + 1] + (u3 - u2) * h * m[d][i + 1]);
    return o;
  };
}
