// All sound is made here: motor whine, tyre, wind, the wheel's warning beeps, cars, impacts.
import { clamp } from './util.js'
export class Sound {
  start() {
    if (this.c) { this.c.resume(); return }
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(), out = this.out = c.createDynamicsCompressor(); this.master = c.createGain(); this.master.gain.value = .8; out.connect(this.master).connect(c.destination)
    const len = c.sampleRate * 2, buf = this.noise = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(out); s.start(Math.random()); return { b, g } }
    this.wind = loop('bandpass', 500, .5); this.tyre = loop('lowpass', 260, .7); this.grit = loop('highpass', 1800, .4); this.drag = loop('bandpass', 900, .8); this.car = loop('lowpass', 420, .8)
    const osc = (type, g0) => { const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = g0; o.connect(g); o.start(); return { o, g } }
    this.m1 = osc('sawtooth', 0); this.m2 = osc('sine', 0); this.m3 = osc('triangle', 0); const f = this.mf = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1500; for (const m of [this.m1, this.m2, this.m3]) m.g.connect(f); f.connect(out)
    this.next = 0
  }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : .8 }
  /** the wheel's hello when the app links to it */
  chime() { if (this.c) { this.beep(1400, .07); setTimeout(() => this.beep(2100, .10), 130) } }
  set(p, v, t = .06) { p.setTargetAtTime(v, this.c.currentTime, t) }
  frame(r, on, cars, slide) {
    if (!this.c) return; const v = on ? r.v : 0, load = clamp(Math.abs(r.lean) * .7 + Math.max(0, r.load - .5)), f = 40 + v / (r.spec.tire.radius * 6.283) * 30   // 30 pole pairs, a common hub motor layout (design)
    this.set(this.m1.o.frequency, f); this.set(this.m2.o.frequency, f * 2.01); this.set(this.m3.o.frequency, f * .5); const mv = on ? .012 + clamp(v / 12) * .02 : 0
    this.set(this.m1.g.gain, mv * (.25 + load)); this.set(this.m2.g.gain, mv * (.7 + load)); this.set(this.m3.g.gain, mv * 1.2); this.set(this.mf.frequency, 500 + v * 60 + load * 1200)
    this.set(this.wind.g.gain, Math.pow(v / 30, 2) * .55); this.set(this.wind.b.frequency, 260 + v * 24); this.set(this.tyre.g.gain, on && !r.airborne ? clamp(v / 20) * .30 : 0); this.set(this.grit.g.gain, on && r.surf !== 'road' ? clamp(v / 10) * .16 : r.scraping ? .3 : 0)
    this.set(this.drag.g.gain, clamp(slide / 14) * .5); let near = 0; for (const c of cars) { const d = Math.hypot(c.x - r.x, c.z - r.z); near = Math.max(near, 9 / (d + 5) * clamp(c.v / 8)); if (c.honk) { c.honk = false; this.horn(d) } } this.set(this.car.g.gain, clamp(near - .12) * .55)
    if (on && this.c.currentTime > this.next) { if (r.tilt > .25) { this.beep(3100, .06); this.next = this.c.currentTime + .11 } else if (r.load > .80) { this.beep(2600, .08); this.next = this.c.currentTime + .30 - clamp((r.load - .8) * 1.6) } }
  }
  beep(f, d) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.value = .045; o.connect(g).connect(this.out); o.start(); g.gain.setTargetAtTime(0, c.currentTime + d, .006); o.stop(c.currentTime + d + .05) }
  horn(d) { const c = this.c; for (const f of [415, 523]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; g.gain.value = .10 * clamp(14 / (d + 6)); o.connect(g).connect(this.out); o.start(); g.gain.setTargetAtTime(0, c.currentTime + .55, .03); o.stop(c.currentTime + .8) } }
  hit(v, metal) { if (!this.c) return; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; b.type = metal ? 'bandpass' : 'lowpass'; b.frequency.value = metal ? 1700 : 240 + v * 30; b.Q.value = metal ? 3 : .8; g.gain.setValueAtTime(clamp(v / 9) * (metal ? .5 : .9), t); g.gain.exponentialRampToValueAtTime(.001, t + (metal ? .22 : .16)); s.connect(b).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + .3) }
}
