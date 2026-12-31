// The sounds at home, chosen by Erwin: the fridge in the kitchen, and three ways to say that the box is here. Worked out sample by sample in bake.js: what is struck rings in its own tones and the room answers. Nothing is recorded.
const TAU = Math.PI * 2, rng = s => () => ((s = Math.imul(s ^ s >>> 15, s | 1) + 0x6D2B79F5 | 0, (s ^ s >>> 14) >>> 0) / 4294967296)
/** two-pole filter over a whole buffer. kind: 'lp' 'hp' 'bp'; f may be a function of time */
function filter(b, sr, kind, f, q = .707) {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0, b0, b1, b2, a1, a2; const set = f => { const w = TAU * Math.min(f, sr * .45) / sr, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a; if (kind === 'lp') { b1 = (1 - c) / n; b0 = b2 = b1 / 2 } else if (kind === 'hp') { b1 = -(1 + c) / n; b0 = b2 = -b1 / 2 } else { b0 = a / n; b1 = 0; b2 = -b0 } a1 = -2 * c / n; a2 = (1 - a) / n }
  const live = typeof f === 'function'; set(live ? f(0) : f); const o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) { if (live && i % 64 === 0) set(f(i / sr)); const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; o[i] = y } return o
}
/** something is struck at t: its tones [Hz, loudness, seconds until it is 60 dB down], and the knock itself */
function strike(b, sr, t, loud, tones, soft = .0006) { const at = Math.round(t * sr); for (const [f, l, d] of tones) { const n = Math.min(b.length - at, d * 1.3 * sr | 0), k = 6.9 / (d * sr), w = TAU * f / sr; for (let i = 0; i < n; i++) b[at + i] += Math.sin(w * i) * loud * l * Math.exp(-k * i) * Math.min(1, i / (soft * sr)) } }
/** a burst of noise: rise, fall in seconds */
function puff(b, sr, r, t, loud, up, down) { const at = Math.round(t * sr), n = Math.min(b.length - at, (up + down * 6) * sr | 0); for (let i = 0; i < n; i++) { const s = i / sr; b[at + i] += (r() * 2 - 1) * loud * (s < up ? s / up : Math.exp(-(s - up) / down)) } }
/** the room: left and right hear a different echo. size: 1 a living room, 2 a stairwell; wet: how much of it */
function room(b, sr, size, wet, dull = 3200) {
  const side = k => { const D = [.0297, .0371, .0411, .0437].map((d, i) => Math.round((d + k * .0013 * (i + 1)) * size * sr)), L = D.map(d => new Float32Array(d)), p = [0, 0, 0, 0], lp = [0, 0, 0, 0], g = D.map(d => 10 ** (-3 * d / sr / (.42 * size))), a = Math.exp(-TAU * dull / sr), o = new Float32Array(b.length), early = [[.0071, .5], [.0123, -.38], [.0189, .3]].map(([d, l]) => [Math.round((d + k * .0011) * size * sr), l])
    for (let i = 0; i < b.length; i++) { const v = L.map((l, j) => l[p[j]]), s = (v[0] + v[1] + v[2] + v[3]) / 2; let e = 0; for (const [d, l] of early) if (i >= d) e += b[i - d] * l; o[i] = b[i] + wet * (e + s * .7); for (let j = 0; j < 4; j++) { lp[j] = (v[j] - s) * (1 - a) + lp[j] * a; L[j][p[j]] = b[i] * .5 + lp[j] * g[j]; p[j] = (p[j] + 1) % D[j] } } return o }
  return [side(0), side(1)]
}
const buffer = (s, sr) => new Float32Array(Math.round(s * sr)), both = (ch, f) => ch.map(f)
/** as loud as the others: the highest point is at level */
function level(ch, l) { let m = 1e-9; for (const c of ch) for (const v of c) m = Math.max(m, Math.abs(v)); return both(ch, c => c.map(v => v * l / m)) }
/** the end runs into the beginning, so that it goes round without a seam */
function round(ch, sr, over) { const n = Math.round(over * sr); return both(ch, c => { const L = c.length - n, o = c.slice(0, L); for (let i = 0; i < n; i++) { const u = i / n; o[i] = c[i] * Math.sqrt(u) + c[L + i] * Math.sqrt(1 - u) } return o }) }
function fridge(sr) { const S = 11, side = p => { const b = buffer(S, sr), r = rng(40 + p); let n = 0; for (let i = 0; i < b.length; i++) { const t = i / sr; n += ((r() * 2 - 1) - n) * .05; b[i] = Math.sin(TAU * 50 * t) * .30 + Math.sin(TAU * 100 * t + p) * (.5 + .12 * Math.sin(t * 2.1)) + Math.sin(TAU * 149.6 * t) * .12 + Math.sin(TAU * 200 * t + 2 * p) * .16 + Math.sin(TAU * 299 * t) * .05 + n * .5 } return b }; return level(round([side(0), side(.7)], sr, 1), .06) }

const tones = (r, list, off = .03) => list.map(([f, l, d]) => [f * (1 + (r() - .5) * off), l * (.8 + r() * .4), d])
const WOOD = [[92, 1, .16], [148, .85, .13], [233, .7, .10], [351, .5, .075], [540, .34, .05], [860, .2, .032], [1390, .1, .02]]
function knocks(sr, S, list, seed, dull = 2600) { const r = rng(seed), b = buffer(S, sr); for (const [t, l] of list) { puff(b, sr, r, t, l * .55, .0004, .0024); strike(b, sr, t, l, tones(r, WOOD, .05), .0008) } return room(filter(b, sr, 'lp', dull), sr, 1.25, .6, 2400) }
const knock = sr => level(knocks(sr, 2, [[.03, .8], [.235, 1], [.43, .92]], 2), .62)
const pound = sr => level(knocks(sr, 2.2, [[.03, .9], [.20, .7], [.36, .95], [.52, 1], [.69, .85]], 9, 1900), .72)
function buzzer(sr) { const b = buffer(1.5, sr), r = rng(3); const on = (t, len) => { const a = t * sr | 0, n = len * sr | 0; let ph = 0; for (let i = 0; i < n; i++) { ph += (100 + .8 * Math.sin(i / sr * 40)) / sr; const p = ph % 1, e = Math.min(1, i / (sr * .008), (n - i) / (sr * .012)); b[a + i] += ((p < .22 ? 1 - p / .11 : 0) + (r() - .5) * .12) * e } }; on(.02, .17); on(.29, .42); const o = filter(b, sr, 'bp', 620, 1.1), p = filter(b, sr, 'bp', 1750, 2); return level(room(b.map((v, i) => v * .12 + o[i] + p[i] * .5), sr, 1.3, .45, 2200), .34) }
/** hum: goes round while you are at home. door: one of them, never the same twice in a row */
export const homeSounds = sr => ({ hum: fridge(sr), door: [pound, knock, buzzer].map(f => f(sr)) })
