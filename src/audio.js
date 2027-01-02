// All sound is made here, no files but Gio's voice (voice.js) and the music. Struck and scraped things are baked into small buffers while the page loads; motor, wind and cars run live.
import { clamp, lerp, noise } from './util.js'
import { BEEP } from './euc.js'
import { bake, echo, HITS, PART, SR, GSR, LEN } from './bake.js'
/** phones: a longer buffer, so that a busy processor leaves no holes in the sound, and a shorter echo that cars do without */
const PHONE = !!globalThis.matchMedia?.('(pointer: coarse)').matches
const dB = x => Math.pow(10, x / 20), rnd = (a, b) => a + Math.random() * (b - a)
/** level of every layer in dB: the one place to balance the game */
const MIX = { wind: -5.5, rush: -8, tyre: -13.5, knob: -31, dirt: -13, motor: -22, car: -6, scrape: -11, grind: -13, hit: 6, ui: -18, eve: -15, echo: -4 }
/** the music: the two that go round and round (where the loop ends, s), and how loud, dB */
const LOOP = { menu: 15.9171, close: 6.9767 }, LOUD = { menu: -15 }
export class Sound {
  /** the baking needs no permission: a worker does it while the page loads */
  constructor() { this.raw = null; try { const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' }); w.onmessage = e => { this.raw = e.data; w.terminate() }; w.onerror = () => w.terminate(); w.postMessage(0) } catch { /* start() bakes */ } }
  start() {
    if (this.c) { this.c.resume(); return }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback' } catch { /* old */ }                // iPhones: play with the ring switch on silent
    this.c = new (window.AudioContext || window.webkitAudioContext)(PHONE ? { latencyHint: .04 } : {}); this.wire()
  }
  /** the same sounds once more somewhere else: for the film studio, which plays and writes what was heard */
  twin(c) { const t = Object.create(Sound.prototype); t.baked = this.baked; t.c = c; t.wire(); return t }
  end() { for (const s of this.runs) s.stop(); this.runs = []; this.master.disconnect() }
  wire() {
    const c = this.c, runs = this.runs = [], raw = this.baked ? null : this.raw || bake(); this.raw = null; this.ends = []; const gain = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g }, lp = (f, to) => { const b = c.createBiquadFilter(); b.type = 'lowpass'; b.frequency.value = f; b.Q.value = .5; b.connect(to); return b }
    // a voice that is silent leaves the graph, see set(): it would cost as much as a loud one
    this.taps = []; const tap = to => { const g = c.createGain(); g.gain.value = 0; g.gain.tap = { g, to, live: false, off: 0 }; this.taps.push(g.gain.tap); return g }
    const buf = (ch, sr = SR) => { const b = c.createBuffer(ch.length, ch[0].length, sr); ch.forEach((d, i) => b.getChannelData(i).set(d)); return b }
    // everything -> limiter -> master. The bed (ride, wind, cars) sinks under a crash, a scrape sinks under each hit
    this.master = gain(1, c.destination); const lim = this.out = c.createDynamicsCompressor(); lim.threshold.value = -7; lim.knee.value = 5; lim.ratio.value = 14; lim.attack.value = .002; lim.release.value = .14; const top = c.createWaveShaper(); top.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * .76)); lim.connect(top).connect(this.master)   // rounds off what the limiter is too slow for; .76 takes back the make-up gain browsers add
    this.bed = gain(1, lim); this.muffle = lp(18000, this.bed); this.dip = gain(1, lim); const mix = this.mix = {}; for (const k in MIX) mix[k] = gain(dB(MIX[k]), k === 'hit' || k === 'ui' || k === 'echo' || k === 'eve' ? lim : k === 'scrape' || k === 'grind' ? this.dip : this.muffle)
    const all = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])); this.baked ||= { home: { hum: buf(raw.home.hum), door: raw.home.door.map(d => buf(d)) }, hits: all(raw.hits, l => l.map(d => buf(d))), panes: all(raw.panes, d => buf(d, GSR)), rubs: all(raw.rubs, d => buf(d)), eve: buf(raw.eve), room: {} }; const { rubs, eve, room } = this.baked; this.home = this.baked.home; this.hits = this.baked.hits; this.panes = this.baked.panes
    this.echo = c.createConvolver(); this.echo.buffer = room[c.sampleRate] ||= buf(echo(c.sampleRate, PHONE ? .6 : 1.3), c.sampleRate); this.echo.connect(PHONE ? gain(1.47, mix.echo) : mix.echo); mix.hit.connect(this.echo); mix.grind.connect(this.echo)                                  // rail, rock wall, forest
    { const s = c.createBufferSource(); s.buffer = eve; s.loop = true; const g = tap(mix.eve); s.connect(g); s.start(); runs.push(s); this.eve = g.gain }
    const loop = (k, to) => { const s = c.createBufferSource(), g = tap(to), f = lp(2000, g); s.buffer = rubs[k]; s.loop = true; s.connect(f); s.start(0, Math.random() * LEN); runs.push(s); return { r: s.playbackRate, f: f.frequency, g: g.gain, b: s.buffer } }
    const side = to => { const p = c.createStereoPanner(); p.connect(to); return p }; this.head = side(mix.wind); this.wind = loop('air', this.head); this.gust = this.wind.b; this.vent = side(mix.rush); this.rush = loop('rush', this.vent); this.tyre = loop('road', mix.tyre); this.away = side(mix.grind); this.dirt = loop('stones', mix.dirt); this.cloth = loop('cloth', mix.scrape); this.grass = loop('grass', mix.scrape); this.grind = loop('grind', this.away); this.skid = loop('skid', this.away); this.guard = loop('guard', mix.scrape)
    const osc = (wave, to) => { const o = c.createOscillator(), g = tap(to); o.setPeriodicWave(c.createPeriodicWave(new Float32Array(wave.length), new Float32Array(wave))); o.connect(g); o.start(); runs.push(o); return { f: o.frequency, g: g.gain } }
    // three cars at a time, each with its own place, tyres, engine, locked wheels and a horn of two notes
    this.voices = [0, 1, 2].map(() => { const pan = side(mix.car), HORN = [0, .5, .7, .75, .85, 1, 1, .9, .7, .5, .35, .25, .15]; if (!PHONE) pan.connect(gain(.3, this.echo)); return { car: null, pan, road: loop('road', pan), engine: osc([0, 1, .8, .5, .6, .3, .35, .2, .2, .1, .12], lp(700, pan)), skid: loop('skid', pan), horn: [osc(HORN, pan), osc(HORN, pan)] } })
    this.knob = osc([0, 1, .5, .35, .22, .12], mix.knob); this.am = gain(1, mix.motor); this.lfo = osc([0, 1], this.am.gain)
    const f = lp(900, this.am); this.tone = f.frequency; this.hum = osc([0, 1, .45, .55, .12, .28, .08, .16], f); this.whine = osc([0, 1, .25, .10], this.am)
    this.next = this.clock = this.fall = this.spin = this.heat = this.heatAt = 0; this.last = {}; this.snaps = 0; this.snapAt = this.paneAt = 0; this.smashAt = -9
    // everything frame() turns while one rides, in one list: what stands in it is what one hears
    const l = v => [v.g, v.r, v.f], o = v => [v.g, v.f]; this.all = [this.eve, this.head.pan, this.vent.pan, this.away.pan, this.tone, ...[this.wind, this.rush, this.tyre, this.dirt, this.cloth, this.grass, this.grind, this.guard, this.skid].flatMap(l), ...[this.knob, this.hum, this.whine, this.lfo].flatMap(o), ...this.voices.flatMap(v => [v.pan.pan, ...l(v.road), ...l(v.skid), ...o(v.engine), ...v.horn.flatMap(o)])]
    for (const g of [this.eve, this.wind.g, this.rush.g, ...this.voices.flatMap(v => [v.road.g, v.skid.g, v.engine.g, ...v.horn.map(h => h.g)])]) g.far = true      // what is round him, and not what he does
  }
  /** the clock. A film is written faster than it runs, so there it is a time of its own (at9) */
  get now() { return this.at9 ?? this.c.currentTime }
  /** how many hits still sound */
  get live() { const t = this.now; return (this.ends = this.ends.filter(e => e > t)).length }
  /** whoever wants to keep what was heard (replay.js) */
  told(k, ...a) { this.tell?.(k, a); this[k](...a) }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : 1 }
  /** a pedal folds against the body, or falls open */
  clack(v) { if (this.c && !(this.now < this.clackAt)) { this.tell?.('clack', [v]); this.clackAt = this.now + .09; this.play('pedal', .10 + .20 * clamp(v / 20), 1.1, 3600, 0, 0) } }
  /** the wheel's hello when the app links to it */
  chime() { if (this.c) { this.beep(1400, .07); setTimeout(() => this.beep(2100, .10), 130) } }
  /** the Play menu: open: a strip folds out, a swish and a soft stop. on, off: the Practice switch, two clicks. go: off you go */
  menu(k) {
    const c = this.c; if (!c) return; const t = this.now + .01, out = this.menuOut ||= c.createGain(); if (!out.wired) { out.gain.value = .5; out.connect(this.out); out.wired = true }
    if (!this.hiss) { const b = this.hiss = c.createBuffer(1, c.sampleRate * .5 | 0, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 }
    const fade = (g, at, len, vol, rise) => { g.gain.setValueAtTime(.0004, at); g.gain.linearRampToValueAtTime(vol, at + rise); g.gain.exponentialRampToValueAtTime(.0004, at + len) }
    const air = (at, f0, f1, len, vol, q, rise = .003) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.hiss; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len); fade(g, at, len, vol, rise); s.connect(f).connect(g).connect(out); s.start(at); s.stop(at + len) }
    const tone = (at, f0, f1, len, vol, type = 'sine') => { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len); fade(g, at, len, vol, .004); o.connect(g).connect(out); o.start(at); o.stop(at + len + .02) }
    const click = (at, f, v = 1) => { air(at, f, f * .7, .022, 1.1 * v, 2.5); tone(at, f * .28, f * .12, .035, .35 * v, 'triangle') }
    if (k === 'open') { air(t, 500, 2600, .24, .5, .9, .09); tone(t + .19, 150, 70, .10, .35) } else if (k === 'on') { click(t, 2600); click(t + .045, 3300, .6) } else if (k === 'off') { click(t, 2300); click(t + .045, 1500, .6) } else if (k === 'go') { air(t, 700, 4200, .40, .6, .8, .22); tone(t + .02, 90, 190, .32, .4) }
  }
  /** a change nobody can hear is not sent */
  set(p, v, t = .06) { const q = p.tap; if (q) { if (v) { q.off = 0; if (!q.live) { q.live = true; q.g.connect(q.to) } } else if (q.live && !q.off) q.off = this.now + t * 9 } if (p.to === undefined || (v ? Math.abs(p.to - v) > Math.abs(v) * .004 : p.to !== v)) { p.to = v; p.setTargetAtTime(v, this.now, t) } }
  put(l, g, rate, cut, t) { this.set(l.g, g, t); if (g) { this.set(l.r, rate); this.set(l.f, cut) } }
  /** what stands there now, for the tape */
  save(a, i) { for (const p of this.all) a[i++] = p.to ?? p.value }
  /** two moments of the tape, f between them. rate: how fast the film runs, down: he lies there */
  again(a, i, k, f, rate, down, fx = true, env = true) {
    const t = this.now, slow = this.slow = clamp(2 - 2 * rate), deaf = Math.exp(-(t - this.smashAt) / .7); this.set(this.bed.gain, (down ? lerp(.7, .28, slow) : 1) * (1 - .85 * deaf), .09); this.set(this.muffle.frequency, 18000 * Math.pow(.07, slow), .09)
    for (const p of this.all) { const v = lerp(a[i++], a[k++], f); this.set(p, p.tap && !(p.far ? env : fx) ? 0 : v, .02) } if (this.at9 === undefined) for (const q of this.taps) if (q.off && t > q.off) { q.off = 0; q.live = false; q.g.disconnect() }
  }
  /** dt: game time. game: { slow: S.slow, doll, surf: body -> 'road' | 'gravel' | 'grass' } */
  frame(r, on, cars, slide, dt = 1 / 60, game = {}) {
    if (!this.c) return
    if (this.drone && !game.doll) this.film(false)      // up again before it was over
    for (const q of this.taps) if (q.off && this.now > q.off) { q.off = 0; q.live = false; q.g.disconnect() }
    const D = game.doll, at = D ? D.b[0].p : r, v = on ? r.v : D ? D.b[0].v.length() : 0, slow = clamp(2 - 2 * (game.slow ?? 1)), hot = on || D, road = r.surf === 'road', T = this.clock += dt, load = clamp(Math.abs(r.lean) * .6 + Math.max(0, r.load - .4) * .9)
    const deaf = Math.exp(-(this.now - this.smashAt) / .7); this.set(this.bed.gain, (D ? lerp(.7, .28, slow) : 1) * (1 - .85 * deaf), .09); this.set(this.eve, clamp(1 - v / 7) * (D ? .5 + .5 * clamp(this.fall - 2) : 1), .5); this.set(this.muffle.frequency, 18000 * Math.pow(.07, slow), .09)
    // wind: gusts of a second or two, faster flutter on top, a rattle at speed. Air hisses through the vents. A turned head has one ear in the wind
    const gust = .45 + 1.1 * noise(T * .6, 3) * (.6 + .8 * noise(T * 2.7, 9)), rattle = 1 + clamp(v / 25) * .5 * (noise(T * 13, 5) - .5), ear = clamp(r.steer * .35 + (noise(T * .9, 7) - .5) * .5, -.6, .6), q0 = v / 22
    this.put(this.wind, Math.min(2, q0 ** 1.5) * gust * rattle, .7 + v / 45, (260 + v * 45) * (.6 + .7 * gust), .04); this.put(this.rush, Math.min(1.8, q0 ** 1.9) * gust * rattle, .75 + v / 60, 1200 + v * 230, .05); this.set(this.head.pan, ear * .6, .12); this.set(this.vent.pan, -ear, .12)
    const sp = r.spec, knobs = sp.tire.knobby, fat = sp.tire.width / .08, zoom = clamp((sp.volts - 84) / 150)   // knobs roar, a slick tyre hisses softly; high voltage sings higher and clearer
    const roll = on && !r.airborne ? clamp(v / 20) ** .8 * (road ? 1 : .4) : 0; this.put(this.tyre, roll * (knobs ? 1.15 * fat : .9), (.35 + v / 17) * (knobs ? .9 : 1.08), (500 + v * 150) * (knobs ? .9 : 1.25), .04); this.set(this.knob.f, 20 + v / .036, .03); this.set(this.knob.g, knobs && road ? roll * 2 * fat * (1 + 1.2 * Math.abs(r.roll)) * (.8 + .4 * noise(T * 7, 4)) : 0, .05)
    this.put(this.dirt, on && !road && !r.airborne ? clamp(v / 10) : 0, .5 + v / 22, r.surf === 'grass' ? 900 : r.surf === 'sand' ? 2300 : 6000, .04)
    // motor: hum at the electrical frequency (30 pole pairs), whine at six times that, both beat with the turning wheel. In a fall you hear the loose wheel race, bite and run out
    const turn = 6.283 * r.spec.tire.radius; if (on) { this.spin = v; this.fall = 0 } else { this.fall += dt; this.spin = D ? lerp(Math.abs(D.spin) * r.spec.tire.radius, this.spin, Math.exp(-dt / .05)) : 0 }
    const run = on ? clamp(v / 2) : D ? (D.motor ? 1.7 : .6) * clamp(this.spin / 3) / (1 + Math.hypot(D.wheel.p.x - at.x, D.wheel.p.z - at.z) / 9) : 0, f = Math.max(12, this.spin / turn * 30), tm = run ? .05 : .012; this.set(this.hum.f, f, .03); this.set(this.whine.f, f * (5.4 + 1.8 * zoom) * (1 + .006 * (noise(T * 5, 1) - .5)), .03); this.set(this.lfo.f, f / 15, .03); this.set(this.lfo.g, run ? .22 : 0)
    this.set(this.hum.g, run * (.45 + .55 * load) * (1.1 - .3 * zoom), tm); this.set(this.whine.g, run * (.05 + .28 * load) * (.65 + 1.05 * zoom) * clamp(this.spin / 8), tm); this.set(this.tone, 350 + 450 * zoom + this.spin * 35 + load * 1500)
    // rubbing: the body on road or grass, the wheel's shell on the road, a pedal in a deep lean
    const soft = D && game.surf ? game.surf(D.b[0]) !== 'road' : 0, n = D ? D.b.reduce((n, b) => n + (b.contact > .5), 0) : 0, rubG = D ? clamp((slide - .7) / 13) ** .7 * (.55 + .45 * clamp(n / 4)) : 0, q = slide / 20, ts = rubG ? .012 : .06
    this.put(this.cloth, soft ? 0 : rubG, .5 + q * .8, 900 + slide * 190, ts); this.put(this.grass, soft ? rubG : 0, .55 + q * .8, 700 + slide * 110, ts)
    const W = D?.wheel, wv = W && W.contact > .5 ? W.v.length() : 0, gd = W ? 1 / (1 + Math.hypot(W.p.x - at.x, W.p.z - at.z) / 9) : 0, hard = W && game.surf ? game.surf(W) === 'road' : 1; this.put(this.grind, W ? clamp((wv - .8) / 12) ** .7 * gd * (hard ? 1 : .35) : on && (r.scraping || r.rub > 0) ? .8 : 0, W ? .6 + wv / 40 : .9 + v / 50, hard ? 1500 + (wv || v) * 260 : 600, wv || on ? .015 : .05)
    // helmet, elbows and knees are hard plastic: they rasp on the road. The loose tyre still turns: it howls where it slips
    const pv = D && !soft ? D.b.reduce((m, b) => b.contact > .5 && /head|farm|shin/.test(b.name) ? Math.max(m, b.v.length()) : m, 0) : 0; this.put(this.guard, pv ? clamp((pv - .6) / 12) ** .7 * .8 : 0, .55 + pv / 35, 1400 + pv * 420, .015)
    const slip = W && W.contact > .5 && hard ? clamp((D.scrub - 1.5) / 12) * gd : 0; this.put(this.skid, slip * .9, .72 + (D?.scrub || 0) / 45, 5000, .03); this.set(this.away.pan, W ? clamp(((W.p.x - at.x) * Math.cos(r.heading) + (W.p.z - at.z) * Math.sin(r.heading)) / 7, -.85, .85) : 0, .05)
    // the three loudest cars, pitch bent by how fast they close in (a little more than real). A car keeps its voice while it is near
    const h = r.heading, rv = on ? v : 0, loud = []; for (const c of cars) {
      const dx = c.x - at.x, dz = c.z - at.z, d = Math.hypot(dx, dz), a = clamp(Math.max(c.v / 9, c.blow > 0 ? 1 : 0)) * 4 / (d + 2); if (a > .04 && hot) loud.push({ c, d, a, pan: clamp((dx * Math.cos(h) + dz * Math.sin(h)) / (d + 3), -.9, .9), bend: 1 - 1.4 / 343 * ((c.vx - Math.sin(h) * rv) * dx + (c.vz + Math.cos(h) * rv) * dz) / (d + .1) })
    }
    loud.sort((a, b) => b.a - a.a); loud.length = Math.min(3, loud.length); for (const w of this.voices) if (!loud.some(l => l.c === w.car)) w.car = null
    for (const l of loud) if (!this.voices.some(w => w.car === l.c)) { const w = this.voices.find(w => !w.car); if (w) w.car = l.c }
    for (const w of this.voices) {
      const l = w.car && loud.find(l => l.c === w.car); if (!l) { this.set(w.road.g, 0); this.set(w.engine.g, 0); this.set(w.skid.g, 0); for (const o of w.horn) this.set(o.g, 0); continue }
      const { c, d, bend } = l, g = Math.min(1, l.a - .04), t = c.blow, honk = t > 0 && (t < .14 || (t > .24 && t < .40) || t > .52) ? 1 : 0                                 // two taps, then a long one, as long as the car is there
      this.put(w.road, g * clamp(c.v / 9), (.5 + c.v / 24) * bend, 500 + 9000 / (1 + d / 9)); this.set(w.engine.f, (34 + c.v * 2.4) * (.9 + .07 * (c.i % 4)) * bend); this.set(w.engine.g, g * .22); this.put(w.skid, (c.lock || 0) * clamp(c.v / 6) * g * 1.3, (.8 + c.v / 45) * bend, 1200 + 7000 / (1 + d / 12), .04); this.set(w.pan.pan, l.pan)
      for (const i of [0, 1]) { this.set(w.horn[i].f, (i ? 514 : 421) * (1 - .03 * (c.i % 3)) * bend, .02); this.set(w.horn[i].g, honk * .5 * Math.min(1, 16 / (d + 8)), .012) }
    }
    const t = this.now; if (on && t > this.next) { if (r.tilt > .25) { this.told('beep', 3100, .06); this.next = t + .11 } else if (r.load > BEEP) { this.told('beep', 2600, .08); this.next = t + .30 - clamp((r.load - BEEP) * 2.1) } }
    this.slow = slow
  }
  /** the phone: there is an order */
  order() { if (this.c) for (const [i, f] of [1180, 1570, 1180, 1570].entries()) setTimeout(() => this.beep(f, .08), i * 125 + (i > 1 ? 130 : 0)) }
  /** the start of a race: a short beep for every red light, a long high one for green */
  light(go) { const c = this.c; if (!c) return; const t = this.now + .01, f = go ? 1320 : 660, d = go ? .62 : .15; for (const [k, wave, l] of [[1, 'square', .075], [1, 'sine', .20], [2, 'sine', .07]]) { const o = c.createOscillator(), g = c.createGain(); o.type = wave; o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l, t + .006); g.gain.setValueAtTime(l, t + d); g.gain.linearRampToValueAtTime(0, t + d + .05); o.connect(g).connect(this.out); o.start(t); o.stop(t + d + .08) } }
  beep(f, d) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f; o.connect(g).connect(this.mix.ui); o.start(); g.gain.setTargetAtTime(0, this.now + d, .006); o.stop(this.now + d + .05) }
  /** air slapped aside by a car that passes close; k 0..1 */
  pass(k) {
    if (!this.c || k < .02) return; this.tell?.('pass', [k]); const c = this.c, t = this.now, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.gust; f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + .06); f.frequency.linearRampToValueAtTime(260, t + .45)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.7 * k, t + .05); g.gain.setTargetAtTime(0, t + .07, .12); s.connect(f).connect(g).connect(this.mix.wind); s.start(t, Math.random() * 1.5); s.stop(t + .8)
  }
  /** v: m/s into the surface. extra: { part: body part, tyre: true if the wheel's tyre struck, surf, why: how the crash began } */
  /** a shoe on the ground */
  step(soft) { if (!this.c) return; this.tell?.('step', [soft]); this.play(soft ? 'limb' : 'tyre', soft ? .10 : .07, rnd(1.25, 1.45), soft ? 700 : 1500, 0, 0) }
  hit(v, metal, extra = {}) {
    if (!this.c) return; this.tell?.('hit', [v, metal, { ...extra, car: !!extra.car }])
    const t = this.now, { part, tyre, surf = 'road', why, car } = extra, soft = surf !== 'road', name = part?.replace(/[RL]$/, ''); if (why) { this.snaps = 0; if (why === 'car') return this.smash(v) } if (part && !metal && v > 8.5) this.snap(name, v)
    if (car && t - this.smashAt < .25) return                                                                    // smash() has these in it already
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
  /** a bone, 20 to 50 ms after the thump so the ear can part them. Four in a fall at most */
  snap(name, v) {
    const t = this.now; if (name === 'head' || name === 'foot' || this.snaps > 3 || t < this.snapAt) return; this.snaps++; this.snapAt = t + .09
    const kind = name === 'chest' || name === 'pelvis' ? 'rib' : 'bone', k = clamp((v - 7) / 9); this.play(kind, (.5 + .6 * k) * dB(HITS[kind].db), rnd(.86, 1.08) * (name === 'thigh' ? .78 : 1), 3800, rnd(-.4, .4), rnd(.02, .05))
  }
  /** head on into a car. v: closing speed. Bumper and shins, then the body folds over the bonnet, then the windscreen. glassAt: seconds until then; null when the caller calls glass() itself */
  smash(v, glassAt = .15) {
    const t = this.now, k = clamp((v - 4) / 16), cut = 3500 + 9000 * k, slow = lerp(1, .85, this.slow || 0), P = (n, g, r, at, pan = 0) => this.play(n, g * dB(HITS[n].db), r * slow * rnd(.96, 1.04), cut, pan, at); this.smashAt = v > 7 ? t : -9; this.heat = 1; this.heatAt = t; this.snapAt = t + .3
    P('panel', .34 + .28 * k, lerp(1.1, .82, k), 0); P('thud', .25 + .25 * k, .9, .004); P('shell', .12 + .16 * k, .7, .012, -.2); if (k > .2) { P('bone', .5 + .5 * k, .85, .036, .25); this.snaps++ }
    P('thud', .2 + .36 * k, .72, .066); P('panel', .12 + .28 * k, .74, .070, .15); if (k > .3) { P('rib', .4 + .4 * k, .95, .092, -.15); this.snaps++ }
    if (k > .15 && glassAt !== null) this.glass(v, glassAt, 0, true)
    if (v > 12) { const o = this.c.createOscillator(), g = this.c.createGain(); o.frequency.value = 3900; g.gain.value = 0; g.gain.setTargetAtTime(dB(-36) * k, t + .25, .08); g.gain.setTargetAtTime(0, t + .9, .8); o.connect(g).connect(this.out); o.start(t); o.stop(t + 5) }                // ears ring
  }
  /** a body into the windscreen; once per crash */
  glass(v, at = 0, pan = 0, own) {
    if (!own) this.tell?.('glass', [v, at, pan]); const t = this.now; if (t < this.paneAt) return; this.paneAt = t + 3; const k = clamp((v - 5) / 15), slow = lerp(1, .85, this.slow || 0)
    this.pane('screen', .40 + .45 * k, lerp(1.12, .92, k) * slow, at, pan); this.play('helmet', .3 + .4 * k, .8 * slow, 6000, pan, at + .003); if (v > 14) this.pane('side', .10 + .16 * k, .95 * slow, at + .10, -pan)
  }
  pane(kind, gain, rate, at, pan) { const c = this.c, s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.panes[kind]; s.playbackRate.value = rate * rnd(.95, 1.05); g.gain.value = gain; p.pan.value = pan; s.connect(g).connect(p).connect(this.mix.hit); s.start(this.now + at); s.onended = () => p.disconnect() }
  /** slow motion in a crash (settings.js). on: the air drops away and a deep drone hangs there; off: a whoosh back to real time */
  film(on) {
    const c = this.c; if (!c || on === !!this.drone) return; const t = this.now
    const whoosh = (f0, f1, r0, r1, len, peak, at) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.gust; s.loop = true; b.type = 'bandpass'; b.Q.value = .9; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); s.playbackRate.setValueAtTime(r0, t); s.playbackRate.exponentialRampToValueAtTime(r1, t + len); g.gain.setValueAtTime(1e-4, t); g.gain.exponentialRampToValueAtTime(peak, t + len * at); g.gain.exponentialRampToValueAtTime(1e-4, t + len); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len + .05) }
    if (on) {
      whoosh(2400, 110, 1.5, .35, .9, 1.1, .12); const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'lowpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(90, t); f.frequency.linearRampToValueAtTime(460, t + 1.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.40, t + .45); f.connect(g).connect(this.out)
      const o = [['sawtooth', 41.2, .5], ['sawtooth', 41.7, .5], ['sawtooth', 61.9, .3], ['sine', 82.4, .5], ['triangle', 165.2, .22]].map(([k, h, l]) => { const o = c.createOscillator(), a = c.createGain(); o.type = k; a.gain.value = l; o.frequency.setValueAtTime(h * 1.12, t); o.frequency.exponentialRampToValueAtTime(h, t + .5); o.connect(a).connect(f); o.start(t); return o }); this.drone = { g, o }
    } else { whoosh(160, 3000, .5, 2.1, .75, 1.2, .68); const { g, o } = this.drone; this.drone = null; g.gain.cancelAndHoldAtTime?.(t); g.gain.setTargetAtTime(0, t + .08, .15); for (const q of o) { q.frequency.setTargetAtTime(q.frequency.value * 1.6, t, .3); q.stop(t + 1.2) } }
  }
  /** short music for the big moments. on: the player wants it. The files are fetched only then. own: a track's own piece in place of the usual one, { start: file } */
  score(on) {
    this.scored = on; if (!on) this.still(); if (!on || !this.c || this.cues) return; this.cues = {}
    for (const k of ['menu', 'start', 'pass', 'passed', 'crash', 'close', 'won', 'lost', 'best']) fetch(`assets/music/${this.own?.[k] || k}.mp3`).then(r => r.arrayBuffer()).then(b => this.c.decodeAudioData(b)).then(b => { this.cues[k] = b; const d = this.due, t = this.now; if (d?.k === k && t < d.t) d.at === undefined ? this.cue(k) : this.cue(k, d.at - t, 0, Math.max(0, d.low - t)) }).catch(() => {})
  }
  /** menu and close play until something else does or still() ends them, so asking again is harmless. wait: seconds from now. rest: seconds before the same one may play again. low: this one belongs to a moment, so if it comes late it joins in where it should be; and it stays low for that many seconds, while somebody speaks */
  cue(k, wait = 0, rest = 0, low) {
    if (this.radio?.on && LOOP[k]) return void this.still()                                          // a song from the phone is playing (songs.js)
    this.due = null; const c = this.c; if (!c || !this.scored || (LOOP[k] && this.song?.k === k)) return; const t = this.now, b = this.cues?.[k]; if (!b) { this.still(); this.due = low === undefined ? { k, t: LOOP[k] ? Infinity : t + 1.5 } : { k, t: t + 5, at: t + wait, low: t + low }; return } if (rest && t < (this.played?.[k] ?? -99) + rest) return; (this.played ||= {})[k] = t; this.still()
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; if (LOOP[k]) { s.loop = true; s.loopStart = .1; s.loopEnd = LOOP[k] } const l = dB(LOUD[k] ?? -7); g.gain.value = l; if (low > .1) { g.gain.setValueAtTime(l * .4, t); g.gain.setValueAtTime(l * .4, t + low); g.gain.linearRampToValueAtTime(l, t + low + .25) } else if (wait < 0) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(l, t + .08) } s.connect(g).connect(this.out); s.start(t + Math.max(0, wait), Math.max(0, -wait)); s.onended = () => g.disconnect(); this.song = { s, g, k, from: t + wait }; this.radio?.duck(wait + b.duration)
  }
  /** how many seconds of this piece have played, or null */
  played9(k) { return this.song?.k === k && this.c.state === 'running' ? this.now - this.song.from : null }
  /** the music fades out. k: only if it is this one */
  still(k) { const q = this.song; if (k && q?.k !== k && this.due?.k !== k) return; this.song = this.due = null; if (q) { const t = this.now; const f = k ? .5 : .12; q.g.gain.setTargetAtTime(0, t, f); q.s.stop(t + f * 5) } }
  /** one note: partials [times, loudness, seconds], struck at t */
  note(f, t, loud, parts, to = this.out) { const c = this.c; for (const [k, l, d] of parts) { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud * l, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + d); o.connect(g).connect(to); o.start(t); o.stop(t + d + .02) } }
  /** inside a house you hear nothing of the street */
  inside(on) { if (this.c && on !== !!this.shut) { this.shut = on; this.hums(on); for (const k in this.mix) if (!/ui|hit|echo/.test(k)) this.mix[k].gain.setTargetAtTime(on ? 0 : dB(MIX[k]), this.now, on ? .05 : .4) } }
  /** a night at home, sped up: crickets in the dark, birds when it gets light */
  night() {
    const c = this.c; if (!c) return; const t = this.now, f = c.createBiquadFilter(), sing = (at, a, b, len, l, pan) => { const o = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(); o.frequency.setValueAtTime(a, t + at); o.frequency.exponentialRampToValueAtTime(b, t + at + len); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(l, t + at + len * .3); g.gain.linearRampToValueAtTime(0, t + at + len); p.pan.value = pan; o.connect(g).connect(p).connect(f); o.start(t + at); o.stop(t + at + len + .02) }; f.type = 'lowpass'; f.frequency.value = 5200; f.connect(this.out)
    for (let i = 0; i < 13; i++) for (let k = 0; k < 3; k++) sing(1.75 + i * .115 + k * .022, 4300 + (i % 2) * 260, 4250 + (i % 2) * 260, .017, .020, i % 2 ? .6 : -.5)
    for (const [at, n, hz, pan] of [[3.35, 3, 2700, -.4], [3.72, 5, 3300, .5], [4.12, 2, 2350, -.2], [4.36, 4, 3050, .3]]) for (let k = 0; k < n; k++) sing(at + k * .078, hz * (1.25 - k * .03), hz * (.86 + (k % 2) * .3), .058, .035, pan); setTimeout(() => f.disconnect(), 7000)
  }
  /** jet engines far above: a deep tearing roar. loud 0 to 1, sharp 0 to 1, pan */
  roar(loud, sharp, pan) {
    const c = this.c; if (!c || (!loud && !this.jet)) return; if (!this.jet) { const p = c.createStereoPanner(), g = c.createGain(), wet = c.createGain(); wet.gain.value = .5; g.gain.value = 0; p.connect(g).connect(this.muffle); g.connect(wet).connect(this.echo); const src = (b, r, type, f, l) => { const s = c.createBufferSource(), q = c.createBiquadFilter(), k = c.createGain(); s.buffer = b; s.loop = true; s.playbackRate.value = r; q.type = type; q.frequency.value = f; k.gain.value = l; s.connect(q).connect(k).connect(p); s.start(0, 1.3); return { s, f: q.frequency, r: s.playbackRate } }; this.jet = { p, g, wet, low: src(this.gust, .42, 'lowpass', 260, 2.2), tear: src(this.rush.b, .55, 'bandpass', 900, 1.1) } }
    const j = this.jet, t = this.now; if (!loud) { this.jet = null; j.g.gain.setTargetAtTime(0, t, .5); for (const k of [j.low, j.tear]) k.s.stop(t + 3); j.low.s.onended = () => { j.g.disconnect(); j.wet.disconnect() }; return }
    j.g.gain.setTargetAtTime(loud * 1.5 * (.82 + .36 * noise(t * 9, 21)), t, .05); j.p.pan.setTargetAtTime(pan, t, .12); j.low.f.setTargetAtTime(150 + 420 * sharp * loud ** .4, t, .15); j.tear.f.setTargetAtTime(300 + 2100 * sharp * loud ** .5, t, .15); j.low.r.setTargetAtTime(.30 + .22 * sharp, t, .3)
  }
  /** somebody is at the door: hard knocks, three knocks or the buzzer, never the same twice in a row */
  door() { const c = this.c; if (!c) return; const n = this.home.door.length; this.came = this.came === undefined ? Math.random() * n | 0 : (this.came + 1 + (Math.random() * (n - 1) | 0)) % n; const s = c.createBufferSource(); s.buffer = this.home.door[this.came]; s.connect(this.out); s.start() }
  /** the fridge hums in the kitchen as long as you are at home */
  hums(on) { const c = this.c, t = this.now; if (on) { const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.home.hum; s.loop = true; g.gain.value = 0; g.gain.setTargetAtTime(1, t, .4); s.connect(g).connect(this.out); s.start(); this.kitchen = { s, g } } else if (this.kitchen) { const { s, g } = this.kitchen; this.kitchen = null; g.gain.setTargetAtTime(0, t, .15); s.stop(t + 1); s.onended = () => g.disconnect() } }
  /** a small triumph, our own: a run on a harp, three chords of brass, bells on top */
  fanfare() {
    const c = this.c; if (!c) return; const t = this.now + .03, bus = c.createGain(), f = c.createBiquadFilter(), hz = n => 440 * 2 ** ((n - 69) / 12); bus.gain.value = .9; bus.connect(this.out); f.type = 'lowpass'; f.Q.value = .6; f.connect(bus); f.frequency.setValueAtTime(700, t); f.frequency.linearRampToValueAtTime(3400, t + 1.05); f.frequency.setTargetAtTime(1300, t + 1.4, .7)
    ;[62, 66, 69, 71, 74, 76, 78, 81, 83, 86].forEach((n, i) => this.note(hz(n), t + i * .042, .11, [[1, 1, .8], [2, .4, .5], [3, .15, .25]], bus))
    for (const [at, len, l, ns] of [[.44, .20, .050, [43, 55, 59, 62, 67]], [.68, .20, .056, [45, 57, 61, 64, 69]], [.94, 1.9, .060, [38, 50, 57, 62, 66, 69, 74]]]) for (const n of ns) for (const d of [-5, 6]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(n); o.detune.setValueAtTime(d - 40, t + at); o.detune.linearRampToValueAtTime(d, t + at + .05); g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(l, t + at + .035); g.gain.setTargetAtTime(l * .7, t + at + .06, .12); g.gain.setTargetAtTime(0, t + at + len, len > 1 ? .35 : .03); o.connect(g).connect(f); o.start(t + at); o.stop(t + at + len + 1.8) }
    this.note(73.4, t + .94, .42, [[1, 1, 1.0], [1.5, .5, .6], [2, .3, .3]], bus); [86, 90, 93, 98].forEach((n, i) => this.note(hz(n), t + .98 + i * .085, .055, [[1, 1, 1.6], [2.76, .35, .7]], bus)); setTimeout(() => bus.disconnect(), 6000)
  }
  /** a recorded line, heard through a helmet */
  clip(buffer, gain, pan = 0) { const c = this.c; if (!c) return; const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = buffer; f.type = 'lowpass'; f.frequency.value = 5200; g.gain.value = gain; p.pan.value = pan; s.connect(f).connect(g).connect(p).connect(this.out); s.start(); s.onended = () => p.disconnect(); return s }
  play(kind, gain, rate, cut, pan, at) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.hits[kind][Math.random() * 3 | 0]; s.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = Math.min(cut, 20000); g.gain.value = gain; p.pan.value = pan
    s.connect(f).connect(g).connect(p).connect(this.mix.hit); const c9 = this.now; s.start(c9 + at); this.ends.push(c9 + at + s.buffer.duration / rate); s.onended = () => p.disconnect()
  }
}
