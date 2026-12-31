// A small band made of arithmetic: plucked strings, reeds, brass, men's voices, whistling, bells, drums. Everything is worked out here, so nobody has rights in the sound
import { writeFileSync } from 'node:fs'
export const SR = 44100, TAU = 2 * Math.PI, hz = m => 440 * 2 ** ((m - 69) / 12)
let seed = 7; export const reseed = n => { seed = n }, rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }, nz = () => rnd() * 2 - 1
const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

/** a resonance: rings at f with width w */
const reso = (x, f, q, g = 1) => { const w = TAU * f / SR, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0, y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v * g } return y }
const low = (x, f) => { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < x.length; i++) x[i] = y += (x[i] - y) * k; return x }
const high = (x, f) => { const k = 1 - Math.exp(-TAU * f / SR); let y = 0; for (let i = 0; i < x.length; i++) { y += (x[i] - y) * k; x[i] -= y } return x }
/** as loud as asked for, whatever the note */
const even = (y, to) => { let e = 0; for (const v of y) e += v * v; return gain(y, to / Math.sqrt(e / y.length + 1e-12)) }
const mix = (a, b, g = 1) => { for (let i = 0; i < Math.min(a.length, b.length); i++) a[i] += b[i] * g; return a }
const gain = (a, g) => { for (let i = 0; i < a.length; i++) a[i] *= g; return a }

export class Band {
  constructor(sec) { this.n = Math.ceil(sec * SR); this.L = new Float32Array(this.n); this.R = new Float32Array(this.n); this.wl = new Float32Array(this.n); this.wr = new Float32Array(this.n) }
  /** t s, sound, loudness, where (-1 left … 1 right), how much room */
  put(t, x, g = 1, pan = 0, wet = .25) { if (this.sum) { let e = 0; for (const v of x) e += v * v; this.sum[this.tag] = (this.sum[this.tag] || 0) + e * g * g } const o = Math.round(t * SR), a = Math.cos((pan + 1) * Math.PI / 4) * g, b = Math.sin((pan + 1) * Math.PI / 4) * g; for (let i = Math.max(0, -o); i < x.length && o + i < this.n; i++) { const v = x[i]; this.L[o + i] += v * a; this.R[o + i] += v * b; this.wl[o + i] += v * a * wet; this.wr[o + i] += v * b * wet } }
  /** the hall: eight echoes that feed one another */
  room(T = 1.8, damp = 4200) {
    const D = [1433, 1601, 1867, 2053, 2251, 2399, 2617, 2797], q = D.map(d => new Float32Array(d)), p = D.map(() => 0), lp = D.map(() => 0), g = D.map(d => 10 ** (-3 * d / SR / T)), k = 1 - Math.exp(-TAU * damp / SR), pre = Math.round(.018 * SR)
    for (let i = 0; i < this.n; i++) { const o = q.map((b, j) => b[p[j]]); let s = 0; for (const v of o) s += v; s *= .25; const a = i >= pre ? this.wl[i - pre] : 0, b = i >= pre ? this.wr[i - pre] : 0; for (let j = 0; j < 8; j++) { const v = (j & 1 ? b : a) * .5 + o[j] - s; lp[j] += (v - lp[j]) * k; q[j][p[j]] = lp[j] * g[j]; p[j] = (p[j] + 1) % D[j] } this.L[i] += o[0] + o[2] - o[4] + o[6]; this.R[i] += o[1] + o[3] - o[5] + o[7] }
  }
  save(file, fade = .5) { let m = 0; for (let i = 0; i < this.n; i++) m = Math.max(m, Math.abs(this.L[i]), Math.abs(this.R[i])); const g = 1.5 / m, b = Buffer.alloc(44 + this.n * 4), f = Math.round(fade * SR); b.write('RIFF', 0); b.writeUInt32LE(36 + this.n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(this.n * 4, 40); const c = v => Math.round(cl(Math.tanh(v * g) / Math.tanh(1.5), -1, 1) * 31000); for (let i = 0; i < this.n; i++) { const e = cl((this.n - i) / f) ** 1.5; b.writeInt16LE(c(this.L[i] * e), 44 + i * 4); b.writeInt16LE(c(this.R[i] * e), 46 + i * 4) } writeFileSync(file, b) }
}

// ---- plucked strings: a burst of noise runs round a loop as long as the note
const string = (f, d, v, { br = .8, T = 1.4, pick = .13, rel = .09 }) => {
  const n = Math.ceil((d + rel * 3) * SR), P = SR / f - .5, N = Math.floor(P), fr = P - N, q = new Float32Array(N + 1), y = new Float32Array(n), k = cl(br * (.55 + .45 * v), .05, 1); let l = 0; for (let i = 0; i <= N; i++) q[i] = l += (nz() - l) * k; const c = Math.max(1, Math.round(N * pick)), e = q.map((s, i) => s - q[(i - c + N + 1) % (N + 1)] * .9); let mean = 0; for (const s of e) mean += s; mean /= N + 1; for (let i = 0; i <= N; i++) q[i] = e[i] - mean
  const g = 10 ** (-3 / (f * T)), gr = 10 ** (-3 / (f * rel)); let i0 = 0, z = 0; const M = N + 1
  for (let i = 0; i < n; i++) { const a = q[i0], b = q[(i0 + 1) % M], s = a * fr + b * (1 - fr), o = .5 * (s + z); z = s; q[i0] = o * (i < d * SR ? g : gr); i0 = (i0 + 1) % M; y[i] = s }
  return y
}
const body = (y, l, dry = .5) => { const o = gain(Float32Array.from(y), dry); for (const [f, q, g] of l) mix(o, reso(y, f, q), g); return o }
export const pluck = {
  prima: (m, d, v = 1) => body(string(hz(m), Math.min(d, .9), v * 1, { br: .95, T: .75, pick: .10 }), [[620, 3, .8], [1250, 3, .7], [2900, 2, .6]], .45 * (1 + .05 * Math.max(0, m - 74))),
  mandolin: (m, d, v = 1) => { const f = hz(m), a = string(f * 1.0018, Math.min(d, 1.4), v, { br: .9, T: 1.3, pick: .12 }), b = string(f / 1.0018, Math.min(d, 1.4), v, { br: .9, T: 1.3, pick: .16 }); return body(mix(a, b), [[420, 3, .7], [880, 3, .7], [2400, 2, .4]], .4 * (1 + .05 * Math.max(0, m - 74))) },
  guitar: (m, d, v = 1) => body(string(hz(m), d, v, { br: .5, T: 2.2, pick: .2 }), [[110, 2, .8], [230, 2, .7], [500, 2, .4]], .6),
  twang: (m, d, v = 1) => { const y = string(hz(m), d, v, { br: .85, T: 3.2, pick: .06, rel: .2 }); for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * 1.7) * (.72 + .28 * Math.sin(TAU * 5.6 * i / SR)); return mix(y, reso(y, 1900, 1.4), .5) },
  bass: (m, d, v = 1) => { const y = string(hz(m), d, v, { br: .28, T: 1.1, pick: .22, rel: .12 }); return body(gain(y, 1.7), [[95, 2, 1], [190, 2, .5]], .9) }
}
/** the pick goes to and fro on one note */
export const tremolo = (b, t, kind, m, d, g = 1, pan = 0, wet = .25, rate = 13.5) => { const n = Math.max(1, Math.round(d * rate)), st = d / n; for (let k = 0; k < n; k++) b.put(t + k * st + (k ? nz() * .004 : 0), pluck[kind](m, st * 1.6, k ? .62 + .1 * (k & 1) : 1), g * (k ? .66 + .3 * k / n : 1), pan, wet) }

// ---- things that sound as long as they are blown
const shape = (i, n, a, r) => cl(i / (a * SR)) * cl((n - i) / (r * SR))
/** harmonics added up. bright(e): how fast they fall off */
const tones = (f, d, { a = .03, r = .06, vib = 0, rate = 5.6, late = .2, top = 22, amp, scoop = 0 }) => { const n = Math.ceil((d + r) * SR), y = new Float32Array(n), K = Math.min(top, Math.floor(9500 / f)), ph = rnd(); let p = ph; for (let i = 0; i < n; i++) { const t = i / SR, v = vib * cl((t - late) / .25) * Math.sin(TAU * rate * t); p += f * (1 + v * .0058 - scoop * Math.exp(-t / .035)) / SR; const e = shape(i, n, a, r); if (e <= 0) continue; let s = 0; const w = TAU * p, c = 2 * Math.cos(w); let s0 = 0, s1 = Math.sin(w); for (let k = 1; k <= K; k++) { s += s1 * amp(k, e, t); const s2 = c * s1 - s0; s0 = s1; s1 = s2 } y[i] = s * e } return y }
export const bayan = (m, d, v = 1) => { const f = hz(m), am = (k, e) => (k % 2 ? 1 : .62) / k ** .82 * Math.exp(-(((k * f - 1300) / 5200) ** 2)) * .5, o = { a: .022, r: .05, top: 26, amp: am }, y = tones(f, d, o); mix(y, tones(f * 1.0042, d, o), .8); mix(y, tones(f * 2, d, { ...o, top: 12 }), .28); return gain(y, .5 * v) }
export const brass = (m, d, v = 1, vib = 1) => gain(tones(hz(m), d, { a: .028, r: .07, vib, late: .16, top: 24, scoop: .035, amp: (k, e, t) => Math.exp(-(k - 1) * (.52 - .27 * v * e * (1 + .5 * Math.exp(-t / .09)))) * (k === 1 ? .7 : 1) }), .30)
export const horn = (m, d, v = 1) => gain(tones(hz(m), d, { a: .05, r: .12, vib: .25, top: 14, amp: (k, e) => Math.exp(-(k - 1) * (.85 - .3 * v * e)) }), .5)
export const strings = (m, d, v = 1, a = .09) => { const f = hz(m), n = Math.ceil((d + .16) * SR), y = new Float32Array(n); for (let q = 0; q < 6; q++) { const g = f * (1 + (q - 2.5) * .0016), r = 5 + rnd(), h = rnd() * 6; let p = rnd(); for (let i = 0; i < n; i++) { const dt = g * (1 + .0035 * Math.sin(TAU * r * i / SR + h)) / SR; p += dt; if (p >= 1) p--; let s = 2 * p - 1; if (p < dt) { const x = p / dt; s -= x + x - x * x - 1 } else if (p > 1 - dt) { const x = (p - 1) / dt; s -= x * x + x + x + 1 } y[i] += s } } for (let i = 0; i < n; i++) y[i] *= shape(i, n, a, .16) * .09 * v; return even(high(low(y, 3600), f * .6), .17 * v) }
/** a lonely whistler; from: the note before, he slides up from it */
export const whistle = (m, d, from = m - 1) => { const f = hz(m), f0 = hz(from), n = Math.ceil((d + .06) * SR), y = new Float32Array(n), air = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR, g = (f0 + (f - f0) * cl(t / .055) ** .6) * (1 + .009 * cl((t - .18) / .3) * Math.sin(TAU * 5.3 * t)); p += g / SR; const e = shape(i, n, .045, .07) * (.92 + .08 * Math.sin(TAU * 5.3 * t)); y[i] = (Math.sin(TAU * p) + .06 * Math.sin(2 * TAU * p)) * e; air[i] = nz() * e } return mix(gain(y, .42), reso(air, f, 9), .32) }
const VOWEL = { a: [[680, 7, 1], [1080, 9, .7], [2500, 12, .35], [3200, 14, .22]], o: [[430, 7, 1], [780, 9, .55], [2500, 12, .16]], u: [[330, 6, 1], [690, 9, .3], [2300, 12, .06]], e: [[500, 7, 1], [1750, 10, .55], [2550, 12, .4], [3300, 14, .2]] }
/** men. n voices, each a little off and a little late; fall: a shout drops at the end */
export const men = (m, d, { vowel = 'o', n = 7, a = .07, r = .12, fall = 0, late = .022 } = {}) => { const N = Math.ceil((d + r + .06) * SR), x = new Float32Array(N); for (let q = 0; q < n; q++) { const f = hz(m) * 2 ** (nz() * (fall ? .9 : .13) / 12), o = Math.floor(rnd() * late * SR), vr = 4.8 + rnd() * 1.2, h = rnd() * 6, L = Math.ceil((d + r) * SR); let p = rnd(), l = 0; for (let i = 0; i < L && i + o < N; i++) { const t = i / SR, g = f * (1 + .007 * Math.sin(TAU * vr * t + h)) * 2 ** (-fall * cl(t / d) ** 2 / 12) * (1 - .06 * Math.exp(-t / .03)) / SR; p += g; if (p >= 1) p--; const pulse = p < .45 ? Math.sin(Math.PI * p / .45) ** 2 * (1 - p) : 0; l += (nz() - l) * .4; x[i + o] += (pulse - .23 + l * (fall ? .10 : .03)) * shape(i, L, a, r) } } const dx = new Float32Array(N); for (let i = 1; i < N; i++) dx[i] = x[i] - x[i - 1] * .93; const y = new Float32Array(N); for (const [f, q, g] of VOWEL[vowel]) mix(y, reso(dx, f, q), g * 2.4); return even(y, .19) }
export const hey = (m = 57) => { const a = men(m, .17, { vowel: 'e', n: 9, a: .012, r: .10, fall: 5, late: .03 }); return even(mix(a, men(m + 5, .15, { vowel: 'e', n: 5, a: .012, r: .10, fall: 6, late: .03 }), .7), .22) }

// ---- struck
const ring = (parts, T) => { const n = Math.ceil(T * SR), y = new Float32Array(n); for (const [f, g, t] of parts) { const k = TAU * f / SR, h = rnd() * 6; for (let i = 0; i < n; i++) y[i] += g * Math.sin(k * i + h) * Math.exp(-6.9 * i / SR / t) } for (let i = 0; i < 60; i++) y[i] *= i / 60; return y }
export const bell = (m, T = 4) => { const f = hz(m); return ring([[f * .5, .5, T], [f, .7, T * .8], [f * 1.19, .55, T * .6], [f * 1.51, .35, T * .5], [f * 2, .6, T * .45], [f * 2.52, .25, T * .3], [f * 3.01, .25, T * .25], [f * 4.12, .18, T * .16], [f * 5.4, .12, T * .1]], T) }
const burst = (T, f, q, g = 1, a = 0) => { const n = Math.ceil(T * SR), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = nz() * Math.exp(-6.9 * i / n) * (a ? cl(i / a / SR) : 1); return reso(x, f, q, g) }
export const drum = {
  timp: (m = 38, T = 1.3) => { const f = hz(m), n = Math.ceil(T * SR), y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += f * (1 + .18 * Math.exp(-t / .02)) / SR; y[i] = (Math.sin(TAU * p) + .4 * Math.sin(TAU * 1.5 * p) * Math.exp(-t * 6) + .25 * Math.sin(TAU * 1.98 * p) * Math.exp(-t * 8)) * Math.exp(-5.2 * t / T) } return mix(y, burst(.05, 900, .8), .9) },
  kick: () => { const n = Math.ceil(.3 * SR), y = new Float32Array(n); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += (48 + 95 * Math.exp(-t / .022)) / SR; y[i] = Math.sin(TAU * p) * Math.exp(-t / .085) } return mix(y, burst(.02, 2200, .7), .5) },
  stomp: () => { const y = drum.kick(); return mix(y, burst(.12, 320, 1.2), 1.6) },
  snare: (v = 1) => mix(gain(ring([[185, .6, .12], [331, .35, .08]], .2), .8), high(burst(.16, 3200, .5), 900), 1.3 * v),
  clap: () => { const n = Math.ceil(.2 * SR), y = new Float32Array(n); for (let k = 0; k < 9; k++) { const o = Math.floor(rnd() * .026 * SR), b = burst(.05 + rnd() * .04, 1100 + rnd() * 900, 1.4); for (let i = 0; i < b.length && i + o < n; i++) y[i + o] += b[i] * .5 } return y },
  tamb: (v = 1) => { const n = Math.ceil(.2 * SR), y = new Float32Array(n); for (const f of [5200, 6900, 8300, 9900]) mix(y, burst(.09 + .08 * v, f, 6), 1); return mix(y, burst(.03, 700, 1), .4 * v) },
  shake: () => high(burst(.05, 7000, .6, 1, .012), 3000),
  cast: () => mix(ring([[1180, .6, .03], [2350, .5, .025], [3900, .3, .02]], .05), burst(.01, 2500, .8), .6),
  cym: (T = 1.8) => { const y = high(burst(T, 7600, .35, 1.2), 2600); return mix(y, burst(T * .7, 4300, 1.5), .5) },
  whip: () => { const n = Math.ceil(.42 * SR), x = new Float32Array(n), y = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = nz(); let b = 0, l = 0; for (let i = 0; i < n; i++) { const t = i / SR, u = cl(t / .2), f = .06 + .5 * u * u; l += (x[i] - l) * f; b += (l - b) * f * .3; y[i] = t < .2 ? (l - b) * u ** 3 * .55 : x[i] * (Math.exp(-(t - .2) / .006) * 1.6 + Math.exp(-(t - .2) / .05) * .22) } return y }
}

// ---- notes. A little of the ABC way of writing: K = sharps or flats, L = beats per unit
const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
export function notes(s, L = .5, K = '') { const key = {}; for (const k of K.split(' ').filter(Boolean)) key[k[0]] = k[1] === '#' ? 1 : -1; let t = 0, bar = {}; const out = []; for (const m of s.matchAll(/(\|)|([\^_=]?)([A-Ga-gz])([,']*)(\d*)(\/?)(-?)/g)) { if (m[1]) { bar = {}; continue } const d = (m[5] ? +m[5] : 1) * (m[6] ? .5 : 1) * L; if (m[3] !== 'z') { const c = m[3].toUpperCase(), o = m[3] === c ? 60 : 72, id = m[3] + m[4]; if (m[2]) bar[id] = m[2] === '^' ? 1 : m[2] === '_' ? -1 : 0; const n = o + STEP[c] + (bar[id] ?? key[c] ?? 0) + 12 * ((m[4].match(/'/g) || []).length - (m[4].match(/,/g) || []).length); const l = out.at(-1); if (l?.tie && l.m === n) { l.d += d; l.tie = !!m[7] } else out.push({ t, d, m: n, tie: !!m[7] }) } t += d } out.beats = t; return out }
const CH = { m: [0, 3, 7], '': [0, 4, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10] }
/** 'Em:4 B7:2' → chords with their beats. m: root near C3 */
export function chords(s) { let t = 0; const o = s.trim().split(/\s+/).map(c => { const [n, d] = c.split(':'), m = n.match(/^([A-G])([#b]?)(.*)$/), r = 48 + STEP[m[1]] + (m[2] === '#' ? 1 : m[2] ? -1 : 0), c0 = { t, d: +d, root: r > 54 ? r - 12 : r, tones: CH[m[3]] }; t += +d; return c0 }); o.beats = t; return o }
/** beats → seconds, from tempo a to tempo b over n beats */
export const clock = (a, b = a, n = 1) => x => { if (a === b) return x * 60 / a; const k = (b - a) / n, y = Math.min(x, n); return 60 / k * Math.log((a + k * y) / a) + Math.max(0, x - n) * 60 / b }
