// All sound is made here, no files. Struck and scraped things are baked into small buffers while the page loads; motor, wind and cars run live.
import { clamp, lerp, noise } from './util.js'
import { BEEP } from './euc.js'
const SR = 24000, dB = x => Math.pow(10, x / 20), rnd = (a, b) => a + Math.random() * (b - a), LEN = 2.5
/** level of every layer in dB: the one place to balance the game */
const MIX = { wind: -14, tyre: -15.5, dirt: -15, motor: -22, car: -9, scrape: -11, grind: -13, hit: 6, ui: -25 }
/** struck things. drop: falling sines [Hz, to Hz, decay s, level]; ring: [Hz, decay s, level]; slap: noise [low Hz, high Hz, decay s, level]; loose: gear that settles [ticks, within s, Hz, level]; db: loudness; heft: a heavy part strikes harder at the same speed */
const HITS = {
  thud: { db: 0, heft: 1.9, drop: [[160, 74, .060, .8], [345, 178, .048, 1]], slap: [320, 1200, .030, 1.8], loose: [5, .17, 1300, .25] },                                          // chest, hips
  limb: { db: -4, heft: 1.3, drop: [[195, 104, .040, .8], [420, 235, .032, .9]], slap: [350, 1300, .024, 1.8] },                                                                    // thigh, upper arm in cloth
  shoe: { db: -7, drop: [[230, 140, .028, 1], [480, 320, .016, .7]], slap: [380, 1500, .013, 1.8] },
  helmet: { db: -1, heft: 1.5, drop: [[230, 130, .045, .9]], ring: [[415, .034, 1], [770, .028, .8], [1290, .020, .6], [2140, .012, .4]], slap: [1200, 6000, .005, 1.2] },
  clack: { db: -5, drop: [[260, 165, .028, .5]], ring: [[640, .018, .7], [1180, .016, 1], [1930, .011, .7], [2870, .007, .4]], slap: [900, 5000, .006, .7], loose: [3, .07, 1500, .40] },   // forearm and shin guards
  shell: { db: -3, ring: [[172, .070, 1], [287, .060, .9], [455, .048, .8], [720, .034, .6], [1130, .022, .45], [1810, .014, .25]], slap: [800, 4500, .006, .6], loose: [6, .22, 2100, .24] },   // the wheel's hollow body
  pedal: { db: -8, drop: [[260, 180, .030, .5]], ring: [[930, .07, .6], [1540, .10, 1], [2470, .08, .7], [3310, .06, .4], [4620, .03, .2]], slap: [1500, 8000, .003, .7] },
  tyre: { db: -4, drop: [[165, 96, .055, .8]], ring: [[236, .055, .9], [395, .040, .6], [630, .022, .3]], slap: [250, 1500, .016, 1.4] }
}
const PART = { chest: 'thud', pelvis: 'thud', head: 'helmet', farm: 'clack', shin: 'clack', foot: 'shoe', uarm: 'limb', thigh: 'limb' }
/** rubbed things. n: grains a second; bursts: changes of pressure a second, depth 0..1; hiss: steady part; res: [Hz, Q, level] */
const RUBS = {
  cloth: { n: 1500, bursts: 11, depth: .95, hiss: .02, res: [[430, 1.1, 1], [1150, 1.6, .8], [2500, 2, .35]] },
  grass: { n: 420, bursts: 7, depth: .9, hiss: .02, res: [[260, .9, 1], [640, 1.1, .7], [3000, 1.4, .18]] },
  grind: { n: 520, bursts: 14, depth: .9, hiss: .01, res: [[455, 5, .8], [1130, 8, 1], [1810, 10, .8], [2900, 9, .4]] },
  stones: { n: 260, bursts: 9, depth: .6, hiss: .01, res: [[700, 2, .8], [1700, 3, 1], [3600, 3, .5]] },
  road: { n: 2600, bursts: 5, depth: .45, hiss: .05, res: [[150, 1, 1], [420, 1.4, .8], [860, 3, .5]] },
  air: { n: 0, bursts: 6, depth: .5, hiss: 1, res: [[190, .5, 1], [520, .6, .5]] }
}
const level = (d, to, peak) => { let m = 0; for (let i = 0; i < d.length; i++) m = peak ? Math.max(m, Math.abs(d[i])) : m + d[i] * d[i]; const k = to / (peak ? m : Math.sqrt(m / d.length)); for (let i = 0; i < d.length; i++) d[i] *= k; return d }
function strike({ drop = [], ring = [], slap, loose }) {
  const n = SR * .4 | 0, d = new Float32Array(n), end = (at, s) => Math.min(n, at + s * 7 * SR)
  const tone = (at, f0, f1, s, l) => { const e = Math.exp(-1 / SR / s), g = Math.exp(-50 / SR), w = 6.283 / SR; let p = 0, df = f0 - f1; for (let i = at, z = end(at, s); i < z; i++) { p += w * (f1 + df); df *= g; l *= e; d[i] += Math.sin(p) * l } }
  const burst = (at, lo, hi, s, l) => { const e = Math.exp(-1 / SR / s), kh = 1 - Math.exp(-6.283 * hi / SR), kl = 1 - Math.exp(-6.283 * lo / SR); let a = 0, b = 0; for (let i = at, z = end(at, s); i < z; i++) { a += (rnd(-2.5, 2.5) - a) * kh; b += (a - b) * kl; l *= e; d[i] += (a - b) * l } }
  for (const [a, b, s, l] of drop) { const k = rnd(.93, 1.07); tone(0, a * k, b * k, s, l) } for (const [f, s, l] of ring) { const k = f * rnd(.95, 1.05); tone(0, k, k, s, l * rnd(.7, 1.1)) } burst(0, ...slap)
  if (loose) for (let i = 0; i < loose[0]; i++) { const at = SR * (.025 + Math.random() * loose[1]) | 0, f = loose[2] * rnd(.6, 1.5), l = loose[3] * rnd(.4, 1); tone(at, f, f, .007, l); burst(at, f * .7, f * 2, .004, l) }
  level(d, 2, 1); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i]) * Math.min(1, i / 12, (n - i) / 600); return level(d, 1, 1)                     // the soft clip adds overtones, so small speakers carry the thump
}
function rub({ n, bursts, depth, hiss, res }) { // runs in a circle, so the loop has no seam
  const N = SR * LEN, x = new Float32Array(N), out = new Float32Array(N), K = Math.round(bursts * LEN), press = Array.from({ length: K }, Math.random)
  for (let i = n * LEN; i > 0; i--) { const a = rnd(-1, 1); x[Math.random() * N | 0] += a * Math.abs(a) }
  for (let i = 0; i < N; i++) { const u = i / N * K, j = u | 0, f = u - j, e = lerp(press[j], press[(j + 1) % K], f * f * (3 - 2 * f)); x[i] = (x[i] + rnd(-1, 1) * hiss) * (1 - depth + depth * 2 * e * e) }
  for (const [f, q, l] of res) { const w = 6.283 * f / SR, al = Math.sin(w) / 2 / q, b = al / (1 + al), c1 = 2 * Math.cos(w) / (1 + al), c2 = (1 - al) / (1 + al); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = -4000; i < N; i++) { const v = x[(i + N) % N], y = b * (v - x2) + c1 * y1 - c2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; if (i >= 0) out[i] += y * l } }
  level(out, .2); return out.map(v => .7 * Math.tanh(v / .7))                     // round off the hardest grains
}

export class Sound {
  /** the baking needs no permission, so it is done while the page loads */
  constructor() { this.hits = {}; for (const k in HITS) this.hits[k] = [0, 1, 2].map(() => [strike(HITS[k])]); this.rubs = {}; for (const k in RUBS) this.rubs[k] = k === 'air' ? [rub(RUBS[k]), rub(RUBS[k])] : [rub(RUBS[k])] }
  start() {
    if (this.c) { this.c.resume(); return }
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }, lp = (f, to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .5; b.connect(to); return b }
    const buf = ch => { const b = c.createBuffer(ch.length, ch[0].length, SR); ch.forEach((d, i) => b.getChannelData(i).set(d)); return b }
    // everything -> limiter -> master. The bed (ride, wind, cars) sinks under a crash, a scrape sinks under each hit
    this.master = gain(1, c.destination); const lim = this.out = c.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .14; const top = c.createWaveShaper(); top.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * .76)); lim.connect(top).connect(this.master)   // rounds off what the limiter is too slow for; .76 takes back the make-up gain browsers add
    this.bed = gain(1, lim); this.muffle = lp(18000, this.bed); this.dip = gain(1, lim); const mix = this.mix = {}; for (const k in MIX) mix[k] = gain(dB(MIX[k]), k === 'hit' || k === 'ui' ? lim : k === 'scrape' || k === 'grind' ? this.dip : this.muffle)
    for (const k in HITS) this.hits[k] = this.hits[k].map(buf)
    const loop = (k, to) => { const s = c.createBufferSource(), g = gain(0, to), f = lp(2000, g); s.buffer = buf(this.rubs[k]); s.loop = true; s.connect(f); s.start(0, Math.random() * LEN); return { r: s.playbackRate, f: f.frequency, g: g.gain, b: s.buffer } }
    this.wind = loop('air', mix.wind); this.gust = this.wind.b; this.tyre = loop('road', mix.tyre); this.dirt = loop('stones', mix.dirt); this.cloth = loop('cloth', mix.scrape); this.grass = loop('grass', mix.scrape); this.grind = loop('grind', mix.grind)
    this.pan = c.createStereoPanner(); this.pan.connect(mix.car); this.car = loop('road', this.pan)
    const osc = (wave, to) => { const o = c.createOscillator(), g = gain(0, to); o.setPeriodicWave(c.createPeriodicWave(new Float32Array(wave.length), new Float32Array(wave))); o.connect(g); o.start(); return { f: o.frequency, g: g.gain } }
    this.engine = osc([0, 1, .8, .5, .6, .3, .35, .2, .2, .1, .12], lp(500, this.pan)); this.am = gain(1, mix.motor); this.lfo = osc([0, 1], this.am.gain)
    const f = lp(900, this.am); this.tone = f.frequency; this.hum = osc([0, 1, .45, .55, .12, .28, .08, .16], f); this.whine = osc([0, 1, .25, .10], this.am)
    this.next = this.clock = this.fall = this.spin = this.heat = this.heatAt = this.live = 0; this.last = {}; this.rubs = null
  }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : 1 }
  /** the wheel's hello when the app links to it */
  chime() { if (this.c) { this.beep(1400, .07); setTimeout(() => this.beep(2100, .10), 130) } }
  set(p, v, t = .06) { if (p.to !== v) { p.to = v; p.setTargetAtTime(v, this.c.currentTime, t) } }
  put(l, g, rate, cut, t) { this.set(l.g, g, t); if (g) { this.set(l.r, rate); this.set(l.f, cut) } }
  /** dt: game time. game: { slow: S.slow, doll, surf: body -> 'road' | 'gravel' | 'grass' } */
  frame(r, on, cars, slide, dt = 1 / 60, game = {}) {
    if (!this.c) return
    const D = game.doll, at = D ? D.b[0].p : r, v = on ? r.v : D ? D.b[0].v.length() : 0, slow = clamp(2 - 2 * (game.slow ?? 1)), hot = on || D, road = r.surf === 'road', T = this.clock += dt, load = clamp(Math.abs(r.lean) * .6 + Math.max(0, r.load - .4) * .9)
    this.set(this.bed.gain, D ? lerp(.7, .28, slow) : 1, .09); this.set(this.muffle.frequency, 18000 * Math.pow(.07, slow), .09)
    // wind: gusts of a second or two with faster flutter on top
    const gust = .45 + 1.1 * noise(T * .6, 3) * (.6 + .8 * noise(T * 2.7, 9)); this.put(this.wind, Math.min(1.4, (v / 22) ** 2) * gust, .7 + v / 45, (260 + v * 45) * (.6 + .7 * gust), .12)
    this.put(this.tyre, on && !r.airborne ? clamp(v / 20) ** .8 * (road ? 1 : .4) : 0, .35 + v / 17, 350 + v * 65, .04)
    this.put(this.dirt, on && !road && !r.airborne ? clamp(v / 10) : 0, .5 + v / 22, r.surf === 'grass' ? 900 : 6000, .04)
    // motor: hum at the electrical frequency (30 pole pairs), whine at six times that, both beat with the turning wheel. In a fall you hear the loose wheel race, bite and run out
    const turn = 6.283 * r.spec.tire.radius; if (on) { this.spin = v; this.fall = 0 } else { this.fall += dt; this.spin = D ? lerp(Math.abs(D.spin) * r.spec.tire.radius, this.spin, Math.exp(-dt / .05)) : 0 }
    const run = on ? clamp(v / 2) : D ? (D.motor ? 1.7 : .6) * clamp(this.spin / 3) / (1 + Math.hypot(D.wheel.p.x - at.x, D.wheel.p.z - at.z) / 9) : 0, f = Math.max(12, this.spin / turn * 30), tm = run ? .05 : .012; this.set(this.hum.f, f, .03); this.set(this.whine.f, f * 6 * (1 + .006 * (noise(T * 5, 1) - .5)), .03); this.set(this.lfo.f, f / 15, .03); this.set(this.lfo.g, .22)
    this.set(this.hum.g, run * (.45 + .55 * load), tm); this.set(this.whine.g, run * (.05 + .28 * load) * clamp(this.spin / 8), tm); this.set(this.tone, 500 + this.spin * 35 + load * 1500)
    // rubbing: the body on road or grass, the wheel's shell on the road, a pedal in a deep lean
    const soft = D && game.surf ? game.surf(D.b[0]) !== 'road' : 0, n = D ? D.b.reduce((n, b) => n + (b.contact > .5), 0) : 0, rubG = D ? clamp((slide - .7) / 13) ** .7 * (.55 + .45 * clamp(n / 4)) : 0, q = slide / 20, ts = rubG ? .012 : .06
    this.put(this.cloth, soft ? 0 : rubG, .5 + q * .8, 900 + slide * 190, ts); this.put(this.grass, soft ? rubG : 0, .55 + q * .8, 700 + slide * 110, ts)
    const W = D?.wheel, wv = W && W.contact > .5 ? W.v.length() : 0, gd = W ? 1 / (1 + Math.hypot(W.p.x - at.x, W.p.z - at.z) / 9) : 0, hard = W && game.surf ? game.surf(W) === 'road' : 1; this.put(this.grind, W ? clamp((wv - .8) / 12) ** .7 * gd * (hard ? 1 : .35) : on && r.scraping ? .8 : 0, W ? .6 + wv / 40 : .9 + v / 50, hard ? 1500 + (wv || v) * 260 : 600, wv || on ? .015 : .05)
    // the loudest car: tyres and engine, pitch bent by how fast it closes in (a little more than real)
    let near = null, top = .05; const h = r.heading, rv = on ? v : 0; for (const c of cars) {
      const dx = c.x - at.x, dz = c.z - at.z, d = Math.hypot(dx, dz), a = clamp(c.v / 9) * 4 / (d + 2), pan = clamp((dx * Math.cos(h) + dz * Math.sin(h)) / (d + 3), -.8, .8), bend = 1 - 1.4 / 343 * ((c.vx - Math.sin(h) * rv) * dx + (c.vz + Math.cos(h) * rv) * dz) / (d + .1)
      if (c.honk) { c.honk = false; if (hot) this.horn(d, pan, bend) } if (a > top) { top = a; near = { d, pan, bend, v: c.v } }
    }
    if (near && hot) { const { d, bend } = near, g = Math.min(1, top - .05); this.put(this.car, g, (.5 + near.v / 24) * bend, 500 + 5000 / (1 + d / 9)); this.set(this.engine.f, (30 + near.v * 2.4) * bend); this.set(this.engine.g, g * .22); this.set(this.pan.pan, near.pan) } else { this.set(this.car.g, 0); this.set(this.engine.g, 0) }
    const t = this.c.currentTime; if (on && t > this.next) { if (r.tilt > .25) { this.beep(3100, .06); this.next = t + .11 } else if (r.load > BEEP) { this.beep(2600, .08); this.next = t + .30 - clamp((r.load - BEEP) * 2.1) } }
    this.slow = slow
  }
  beep(f, d) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f; o.connect(g).connect(this.mix.ui); o.start(); g.gain.setTargetAtTime(0, c.currentTime + d, .006); o.stop(c.currentTime + d + .05) }
  horn(d, pan = 0, bend = 1) { const c = this.c, p = c.createStereoPanner(), t = c.currentTime; p.pan.value = pan; p.connect(this.muffle); for (const f of [415, 523]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f * bend; g.gain.value = 0; g.gain.setTargetAtTime(.20 * clamp(14 / (d + 6)), t, .012); g.gain.setTargetAtTime(0, t + .55, .03); o.connect(g).connect(p); o.start(); o.stop(t + .8) } }
  /** air slapped aside by a car that passes close; k 0..1 */
  pass(k) {
    if (!this.c || k < .02) return; const c = this.c, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.gust; f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + .06); f.frequency.linearRampToValueAtTime(260, t + .45)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.1 * k, t + .05); g.gain.setTargetAtTime(0, t + .07, .12); s.connect(f).connect(g).connect(this.mix.wind); s.start(t, Math.random() * 1.5); s.stop(t + .8)
  }
  /** v: m/s into the surface. extra: { part: body part, tyre: true if the wheel's tyre struck, surf, why: how the crash began } */
  hit(v, metal, extra = {}) {
    if (!this.c) return
    const t = this.c.currentTime, { part, tyre, surf = 'road', why } = extra, soft = surf !== 'road', name = part?.replace(/[RL]$/, '')
    const kind = why ? (metal ? 'shell' : 'tyre') : metal || part === 'wheel' ? (tyre ? 'tyre' : tyre === false || Math.random() < .6 ? (Math.random() < .5 ? 'pedal' : 'shell') : 'tyre') : PART[name] || 'tyre', loud = clamp((v * (HITS[kind].heft || 1) - .6) / 9.4) ** 1.2
    // 20 contacts in a row must not add up to noise: each hit is held down by the ones just before it, unless it is much harder
    const last = this.last[kind]; if (last && t - last.t < .08 && loud < last.loud * 1.5) return
    this.heat *= Math.exp((this.heatAt - t) / .35); this.heatAt = t; const g = loud * loud / (loud + this.heat * 1.4); if (!(g > .012) || this.live > 11) return
    this.heat += g; this.last[kind] = { t, loud }
    const pan = rnd(-.3, .3), rate = (1.07 - v * .012) * lerp(1, .8, this.slow || 0) * rnd(.95, 1.05), cut = soft ? 350 + v * 120 : 1300 + v * 800, play = (k, a, r = 1, at = 0) => this.play(k, a * dB(HITS[k].db), rate * r, cut, pan, at)
    play(kind, g); if (soft && kind !== 'thud' && !metal) play('limb', g * .7, .9)
    if (why) { play('thud', g * .8, .85); play(metal ? 'pedal' : 'shell', g, why === 'rail' ? .42 : .9, .012) } else if (v > 5 && kind !== 'thud') play(metal ? 'shell' : 'thud', g * .6, 1, .006)            // the weight behind a hard one
    const dip = this.dip.gain; dip.cancelScheduledValues(t); dip.setTargetAtTime(1 - .8 * Math.min(1, g * 2.5), t, .004); dip.setTargetAtTime(1, t + .06 + .08 * g, .10)
  }
  play(kind, gain, rate, cut, pan, at) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.hits[kind][Math.random() * 3 | 0]; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = gain; p.pan.value = pan
    s.connect(f).connect(g).connect(p).connect(this.mix.hit); s.start(c.currentTime + at); this.live++; s.onended = () => { this.live--; p.disconnect() }
  }
}
