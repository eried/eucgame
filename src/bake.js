// Every sound that is baked, no files. Runs in a worker while the page loads (audio.js starts it), or on the spot when there is no worker.
import { lerp } from './util.js'
import { homeSounds } from './homesounds.js'
export const SR = 24000, GSR = 44100, LEN = 2.5
const rnd = (a, b) => a + Math.random() * (b - a)
/** struck things. drop: falling sines [Hz, to Hz, decay s, level]; ring: [Hz, decay s, level]; slap: noise [low Hz, high Hz, decay s, level]; loose: gear that settles [ticks, within s, Hz, level]; db: loudness; heft: a heavy part strikes harder at the same speed */
export const HITS = {
  thud: { db: 0, heft: 1.9, drop: [[160, 74, .060, .8], [345, 178, .048, 1]], slap: [320, 1200, .030, 1.8], loose: [5, .17, 1300, .25] },                                          // chest, hips
  limb: { db: -4, heft: 1.3, drop: [[195, 104, .040, .8], [420, 235, .032, .9]], slap: [350, 1300, .024, 1.8] },                                                                    // thigh, upper arm in cloth
  shoe: { db: -7, drop: [[230, 140, .028, 1], [480, 320, .016, .7]], slap: [380, 1500, .013, 1.8] },
  helmet: { db: -1, heft: 1.5, drop: [[230, 130, .045, .9]], ring: [[415, .034, 1], [770, .028, .8], [1290, .020, .6], [2140, .012, .4]], slap: [1200, 6000, .005, 1.2] },
  clack: { db: -5, drop: [[260, 165, .028, .5]], ring: [[640, .018, .7], [1180, .016, 1], [1930, .011, .7], [2870, .007, .4]], slap: [900, 5000, .006, .7], loose: [3, .07, 1500, .40] },   // forearm and shin guards
  shell: { db: -3, drop: [[205, 120, .034, 1]], ring: [[287, .022, .8], [455, .017, .7], [720, .012, .5], [1130, .008, .3]], slap: [450, 2600, .009, 1.1], loose: [5, .18, 1100, .16] },   // the wheel's hollow body: a knock on a plastic box
  pedal: { db: -8, drop: [[330, 200, .024, 1], [640, 430, .013, .7]], ring: [[520, .014, .5], [910, .009, .4]], slap: [500, 2800, .007, 1.3] },     // a dead knock: held by rubber and bolts, it must not ring
  bone: { db: -1, drop: [[205, 110, .035, .55]], crack: [7, .042, 850, 3600, 1.2], slap: [300, 1100, .009, .5] },                 // forearm or shin: a few hard snaps, dulled by flesh
  rib: { db: -4, drop: [[150, 84, .050, .8]], crack: [14, .120, 620, 2400, .75], slap: [260, 1000, .016, .9] },                    // chest: a run of small ones
  panel: { db: 0, heft: 1.4, drop: [[96, 54, .100, 1]], ring: [[94, .110, .7], [167, .095, .75], [263, .080, .65], [418, .058, .55], [655, .042, .4], [1040, .028, .28], [1730, .018, .16]], slap: [180, 1700, .020, 1.3], loose: [16, .17, 2200, .24] },   // bonnet and bumper: sheet steel that buckles
  tyre: { db: -4, drop: [[165, 96, .055, .8]], ring: [[236, .055, .9], [395, .040, .6], [630, .022, .3]], slap: [250, 1500, .016, 1.4] }
}
export const PART = { chest: 'thud', pelvis: 'thud', head: 'helmet', farm: 'clack', shin: 'clack', foot: 'shoe', uarm: 'limb', thigh: 'limb' }
/** rubbed things. n: grains a second; bursts: changes of pressure a second, depth 0..1; hiss: steady part; res: [Hz, Q, level] */
export const RUBS = {
  cloth: { n: 1500, bursts: 11, depth: .95, hiss: .02, res: [[430, 1.1, 1], [1150, 1.6, .8], [2500, 2, .35]] },
  grass: { n: 420, bursts: 7, depth: .9, hiss: .02, res: [[260, .9, 1], [640, 1.1, .7], [3000, 1.4, .18]] },
  grind: { n: 520, bursts: 14, depth: .9, hiss: .01, res: [[455, 3, .9], [1130, 3.5, 1], [1810, 3.5, .7], [2900, 3, .3]] },
  stones: { n: 260, bursts: 9, depth: .6, hiss: .01, res: [[700, 2, .8], [1700, 3, 1], [3600, 3, .5]] },
  road: { n: 2600, bursts: 5, depth: .45, hiss: .05, res: [[150, 1, 1], [420, 1.4, .8], [860, 3, .5]] },
  guard: { n: 900, bursts: 18, depth: .85, hiss: .01, res: [[1050, 4, .9], [1900, 5, 1], [3200, 6, .7], [4700, 6, .3]] },
  skid: { n: 3000, bursts: 21, depth: .55, hiss: .01, res: [[610, 9, .7], [905, 16, 1], [1340, 12, .5], [2100, 5, .25]] },
  rush: { n: 0, bursts: 9, depth: .4, hiss: 1, res: [[950, .5, .8], [2300, .5, 1], [4800, .6, .45]] },                                                    // air through the vents of the helmet
  air: { n: 0, bursts: 6, depth: .5, hiss: 1, res: [[190, .5, 1], [520, .6, .5]] }
}
const level = (d, to, peak) => { let m = 0; for (let i = 0; i < d.length; i++) m = peak ? Math.max(m, Math.abs(d[i])) : m + d[i] * d[i]; const k = to / (peak ? m : Math.sqrt(m / d.length)); for (let i = 0; i < d.length; i++) d[i] *= k; return d }
function strike({ drop = [], ring = [], slap, loose, crack }) {
  const n = SR * .4 | 0, d = new Float32Array(n), end = (at, s) => Math.min(n, at + s * 7 * SR)
  const tone = (at, f0, f1, s, l) => { const e = Math.exp(-1 / SR / s), g = Math.exp(-50 / SR), w = 6.283 / SR; let p = 0, df = f0 - f1; for (let i = at, z = end(at, s); i < z; i++) { p += w * (f1 + df); df *= g; l *= e; d[i] += Math.sin(p) * l } }
  const burst = (at, lo, hi, s, l) => { const e = Math.exp(-1 / SR / s), kh = 1 - Math.exp(-6.283 * hi / SR), kl = 1 - Math.exp(-6.283 * lo / SR); let a = 0, b = 0; for (let i = at, z = end(at, s); i < z; i++) { a += (rnd(-2.5, 2.5) - a) * kh; b += (a - b) * kl; l *= e; d[i] += (a - b) * l } }
  for (const [a, b, s, l] of drop) { const k = rnd(.93, 1.07); tone(0, a * k, b * k, s, l) } for (const [f, s, l] of ring) { const k = f * rnd(.95, 1.05); tone(0, k, k, s, l * rnd(.7, 1.1)) } burst(0, ...slap)
  if (loose) for (let i = 0; i < loose[0]; i++) { const at = SR * (.025 + Math.random() * loose[1]) | 0, f = loose[2] * rnd(.6, 1.5), l = loose[3] * rnd(.4, 1); tone(at, f, f, .007, l); burst(at, f * .7, f * 2, .004, l) }
  if (crack) { const [m, within, lo, hi, l] = crack; for (let i = 0; i < m; i++) { const at = SR * within * (i ? Math.random() ** 1.5 : 0) | 0, f = lo * Math.pow(hi / lo, Math.random()), a = l * (i ? rnd(.3, 1) : 1); burst(at, f * .6, f * 1.8, rnd(.0008, .0025), a * 1.6); tone(at, f, f * .92, rnd(.003, .008), a * .7); tone(at, f * 1.73, f * 1.6, .003, a * .4) } }   // fibres that give one after the other
  level(d, 2, 1); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i]) * Math.min(1, i / 12, (n - i) / 600); return level(d, 1, 1)                     // the soft clip adds overtones, so small speakers carry the thump
}
function rub({ n, bursts, depth, hiss, res }) { // runs in a circle, so the loop has no seam
  const N = SR * LEN, x = new Float32Array(N), out = new Float32Array(N), K = Math.round(bursts * LEN), press = Array.from({ length: K }, Math.random)
  for (let i = n * LEN; i > 0; i--) { const a = rnd(-1, 1); x[Math.random() * N | 0] += a * Math.abs(a) }
  for (let i = 0; i < N; i++) { const u = i / N * K, j = u | 0, f = u - j, e = lerp(press[j], press[(j + 1) % K], f * f * (3 - 2 * f)); x[i] = (x[i] + rnd(-1, 1) * hiss) * (1 - depth + depth * 2 * e * e) }
  for (const [f, q, l] of res) { const w = 6.283 * f / SR, al = Math.sin(w) / 2 / q, b = al / (1 + al), c1 = 2 * Math.cos(w) / (1 + al), c2 = (1 - al) / (1 + al); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = -4000; i < N; i++) { const v = x[(i + N) % N], y = b * (v - x2) + c1 * y1 - c2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (i >= 0) out[i] += y * l } }
  level(out, .2); return out.map(v => .7 * Math.tanh(v / .7))                     // round off the hardest grains
}

/** breaking glass, stereo, baked at 44.1 kHz because glass lives above 5 kHz. The pane gives, small cracks thin out, the pieces land.
 * boom: [Hz, to Hz, decay s, level]; snaps: [when s, level]; crackle: [grains, thins out over s, low Hz, high Hz, level]; rain: [pieces, from s, over s, low Hz, high Hz, level] */
const PANES = {
  screen: { len: 1.7, boom: [[128, 66, .075, 1], [330, 190, .038, .7], [520, 300, .028, .5]], snaps: [[0, 1], [.011, .7], [.027, .85], [.058, .5], [.096, .35]], crackle: [520, .085, 900, 6800, .5], rain: [90, .16, .55, 2300, 8200, .16] },   // laminated: dull and crunchy, few loose pieces
  side: { len: 1.9, boom: [[210, 140, .03, .5]], snaps: [[0, 1], [.006, .8]], crackle: [900, .040, 2200, 10500, .5], rain: [240, .07, .50, 3000, 11000, .22] }                                                     // tempered: one bang, then a shower
}
function shatter({ len, boom, snaps, crackle, rain }) {
  const n = GSR * len | 0, out = [new Float32Array(n), new Float32Array(n)]
  const ring = (at, f, s, l, pan) => { const w = 6.283 * f / GSR, r = Math.exp(-1 / GSR / s), c = 2 * r * Math.cos(w), q = r * r, a = l * Math.cos((pan + 1) * .785), b = l * Math.sin((pan + 1) * .785), z = Math.min(n, at + s * 6 * GSR); let y2 = 0, y1 = r * Math.sin(w); for (let i = at + 1; i < z; i++) { out[0][i] += y1 * a; out[1][i] += y1 * b; const y = c * y1 - q * y2; y2 = y1; y1 = y } }
  const tick = (at, hi, s, l, pan) => { const e = Math.exp(-1 / GSR / s), k = 1 - Math.exp(-6.283 * hi / GSR), a = 1 - Math.max(0, pan), b = 1 + Math.min(0, pan), z = Math.min(n, at + s * 6 * GSR); let y = 0, o = 0; for (let i = at; i < z; i++) { const p = y; y += (rnd(-2, 2) - y) * k; l *= e; o = (y - p) * l; out[0][i] += o * a; out[1][i] += o * b } }
  const log = (a, b) => a * Math.pow(b / a, Math.random())
  for (const [f0, f1, s, l] of boom) { let p = 0, g = l, df = f0 - f1; const e = Math.exp(-1 / GSR / s), k = Math.exp(-50 / GSR); for (let i = 0; i < Math.min(n, s * 7 * GSR); i++) { p += 6.283 * (f1 + df) / GSR; df *= k; g *= e; out[0][i] += Math.sin(p) * g; out[1][i] += Math.sin(p) * g } }
  for (const [t, l] of snaps) { const at = t * GSR | 0; tick(at, 9000, .0035, l * 1.6, 0); tick(at, 2600, .012, l, rnd(-.3, .3)); for (let i = 0; i < 5; i++) ring(at, log(1400, 7600), rnd(.004, .014), l * .35, rnd(-.6, .6)) }
  { const [m, tau, lo, hi, l] = crackle; for (let i = 0; i < m; i++) { const t = -Math.log(1 - Math.random()) * tau, a = l * Math.random() ** 4 * 1.6 + l * .06, at = t * GSR | 0, p = rnd(-.9, .9); if (at >= n - 2) continue; tick(at, hi, rnd(.0004, .0016), a, p); ring(at, log(lo, hi), rnd(.002, .009), a * .6, p) } }
  { const [m, from, tau, lo, hi, l] = rain; for (let i = 0; i < m; i++) { const t = from - Math.log(1 - Math.random()) * tau * .6, a = l * (.12 + Math.random() ** 3), p = rnd(-1, 1), f = log(lo, hi); for (const h of [0, rnd(.03, .07), rnd(.08, .13)]) { const at = (t + h) * GSR | 0; if (at >= n - 2) break; const b = a * (h ? .4 : 1); tick(at, 12000, .0005, b, p); ring(at, f, rnd(.012, .045), b, p); if (f * 2.32 < 16000) ring(at, f * 2.32, rnd(.006, .02), b * .5, p); if (Math.random() < .5) break } } }   // each piece bounces once or twice; 2.32 is the second tone of a small plate
  let m = 0; for (const d of out) for (let i = 0; i < n; i++) { d[i] = Math.tanh(d[i] * 1.2) * Math.min(1, (n - i) / 2000); m = Math.max(m, Math.abs(d[i])) } for (const d of out) for (let i = 0; i < n; i++) d[i] /= m; return out
}
/** evening beside the road, 9 s stereo, no seam: seven crickets, near and far, and leaves */
function evening() {
  const N = SR * 9, out = [new Float32Array(N), new Float32Array(N)]
  for (let k = 0; k < 7; k++) { const f = rnd(4050, 5100), n = Math.round(9 / rnd(.45, .95)), pulses = 3 + (Math.random() * 2 | 0), pan = rnd(0, 1), l = k < 2 ? 1 : rnd(.12, .4), ph = Math.random() * N / n
    for (let i = 0; i < n; i++) { if (Math.random() < .08) continue; const jit = rnd(-.02, .02) * SR; for (let j = 0; j < pulses; j++) { const at = ph + i * N / n + jit + j * .026 * SR | 0, m = .017 * SR | 0; for (let q = 0; q < m; q++) { const y = Math.sin(6.283 * f * (1 - .012 * q / m) * q / SR) * Math.sin(3.1416 * q / m) ** 2 * l * (.7 + .1 * j), z = (at + q + N) % N; out[0][z] += y * Math.cos(pan * 1.57); out[1][z] += y * Math.sin(pan * 1.57) } } } }
  return out.map(d => { let a = 0, b = 0, c = 0; const w = new Float32Array(N), p = [rnd(0, 6), rnd(0, 6)]; for (let i = -6000; i < N; i++) { const x = rnd(-1, 1); a += (x - a) * .55; b += (a - b) * .10; c = a - b; if (i >= 0) w[i] = c * (.45 + .26 * Math.sin(i / N * 6.283 * 2 + p[0]) + .13 * Math.sin(i / N * 6.283 * 5 + p[1])) }
    for (let i = 0; i < 600; i++) { const t = i / 600; w[i] = w[i] * t + w[N - 600 + i] * (1 - t) } return d.map((v, i) => v * .28 + w[i] * .22) })
}
/** how a mountain road answers: rail and trees at once, the rock wall a moment later, then the forest. [when s, level, side] */
export function echo(sr, len = 1.3) {
  const n = sr * len | 0, out = [new Float32Array(n), new Float32Array(n)]
  for (const [t, l, s] of [[.013, .5, 1], [.027, .38, 0], [.041, .30, 1], [.083, .42, 0], [.091, .34, 1], [.152, .26, 1], [.171, .22, 0]]) { let y = 0; const at = t * sr | 0, m = .004 * sr | 0; for (let i = 0; i < m; i++) { y += (rnd(-1, 1) - y) * .5; out[s][at + i] += y * l * (1 - i / m); out[1 - s][Math.min(n - 1, at + i + 14)] += y * l * .45 * (1 - i / m) } }
  for (const d of out) { let y = 0; for (let i = .03 * sr | 0; i < n; i++) { const t = i / sr; y += (rnd(-1, 1) - y) * Math.max(.05, .5 * Math.exp(-t * 2.4)); d[i] += y * .055 * Math.min(1, (t - .03) / .08) * Math.exp(-t / .24) } }
  return out
}

export function bake() {
  const o = { hits: {}, rubs: {}, panes: {}, eve: evening(), home: homeSounds(SR) }
  for (const k in HITS) o.hits[k] = [0, 1, 2].map(() => [strike(HITS[k])]); for (const k in RUBS) o.rubs[k] = k === 'air' || k === 'rush' ? [rub(RUBS[k]), rub(RUBS[k])] : [rub(RUBS[k])]; for (const k in PANES) o.panes[k] = shatter(PANES[k]); return o
}
if (typeof WorkerGlobalScope !== 'undefined') onmessage = () => { const o = bake(), t = []; (function dig(x) { if (x.buffer) t.push(x.buffer); else for (const k in x) dig(x[k]) })(o); postMessage(o, t) }
