// Keys, touch, tilt, gamepad. One finger anywhere: rest to roll, slide up to punch, down to brake, sideways to carve. Or tilt the phone to carve.
import { clamp, wrapAngle } from './util.js'
/** a held key leans in slowly, so a tap is a small correction; letting go stands up quickly */
export const keySteer = (now, dir, dt) => { const rate = dir && dir * now >= 0 ? (Math.abs(now) < .4 ? 4.5 : 1.5) : 6; return now + clamp(dir - now, -rate * dt, rate * dt) }
/** the finger's travel in css pixels: full steer, full punch, full brake, and what counts as resting; it leans to .9, the pedal scrapes above that */
export const TRAVEL = { side: 60, up: 72, more: 40, down: 60, side0: 4, up0: 10, down0: 12, gate: .25, roll: 8.3 }
/** what a finger asks for. t.u: the way up, longer on slow wheels. t: { dx right, dy up, l r d travel left in each direction, brake: braking already } */
export function thumb(t, side = true) {
  const T = TRAVEL, a = side ? Math.abs(t.dx) : 0, k = clamp((a - T.side0) / ((t.dx < 0 ? t.l : t.r) - T.side0)), dead = T.down0 + (t.brake ? 0 : T.gate * a), brake = clamp((-t.dy - dead) / (t.d - dead)); t.brake = brake > 0
  return { steer: Math.sign(t.dx) * .9 * (.65 * k + .35 * k * k), punch: clamp((t.dy - T.up0) / ((t.u || T.up) - T.up0)), brake }
}
const touchy = v => document.documentElement.classList.toggle('touch', v)
export class Input {
  constructor(el) {
    this.k = new Set(); this.mode = 'touch'; this.tilt = null; this.steer = 0; this.slow = 0; this.on = {}; this.finger = null; this.two = null
    if (matchMedia('(pointer: coarse)').matches) touchy(true)
    addEventListener('keydown', e => {
      if (/^(Enter|Space)$/.test(e.code) && e.target.closest?.('button,a')) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.ctrlKey || e.metaKey || e.altKey) return
      this.k.add(e.code); if (!e.repeat) this.on.key?.(e.code, e)
    })
    addEventListener('keyup', e => e.key === 'Meta' ? this.k.clear() : this.k.delete(e.code))      // macOS sends no keyup while Cmd is down
    addEventListener('blur', () => { this.k.clear(); this.finger = null })
    // every finger has its own beginning; off: those on something else than the road (claim). They tap, the other one rides on
    this.off = new Set(); const from = new Map(); for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(n, e => {
      e.preventDefault(); touchy(true); const end = /end|cancel/.test(n)
      for (const t of e.changedTouches) { const x = t.clientX, y = t.clientY, id = t.identifier; if (n === 'touchstart') { from.set(id, { x, y, t: e.timeStamp }); if (this.on.claim?.(x, y)) this.off.add(id) } else if (n === 'touchend') { const a = from.get(id); this.on.tap?.(x, y, !!a && e.timeStamp - a.t < 280 && Math.hypot(x - a.x, y - a.y) < 12, this.off.has(id)) } }
      this.swipe(e, n, from); this.touch(e); if (end) for (const t of e.changedTouches) { this.off.delete(t.identifier); from.delete(t.identifier) }
    }, { passive: false })
  }
  /** a second finger slides up or down beside the one that rides: lift(1) or lift(-1), once per slide; to either side: aside(). Both put down together only mean the camera, so the riding finger keeps what it asked for */
  swipe(e, n, from) {
    const all = [...e.targetTouches].filter(p => !this.off.has(p.identifier)), t = this.finger; if (!t || all.length !== 2) { this.two = null; return } const p = all.find(p => p.identifier !== t.id), a = p && from.get(p.identifier), b = from.get(t.id), q = all.find(p => p.identifier === t.id); if (!a || !q) return
    const s = this.two?.id === p.identifier ? this.two : this.two = { id: p.identifier, both: !!b && Math.abs(a.t - b.t) < 160, y: q.clientY, x: q.clientX, done: false }
    if (s.both && e.timeStamp - a.t < 700) { t.y0 += q.clientY - s.y; t.x0 += q.clientX - s.x } s.y = q.clientY; s.x = q.clientX
    const dx = p.clientX - a.x, dy = a.y - p.clientY; if (!s.done && e.timeStamp - a.t < 700 && Math.abs(dy) > 46 && Math.abs(dy) > Math.abs(dx) * 1.6) { s.done = true; this.on.lift?.(Math.sign(dy)) } else if (!s.done && e.timeStamp - a.t < 700 && Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.6) { s.done = true; this.on.aside?.() }
  }
  touch(e) {
    const T = TRAVEL, all = [...e.targetTouches].filter(p => !this.off.has(p.identifier)); let t = this.finger, p = all.find(p => p.identifier === t?.id)     // off: fingers on something else than the road (claim)
    if (!p) { // the first finger, or the next one with its own centre. Near an edge the travel shrinks to the room that is left
      p = all[0]; if (!p) { this.finger = null; return } const x = p.clientX, y = p.clientY, room = (a, m) => clamp(a, m / 2, m)
      t = this.finger = { id: p.identifier, x0: x, y0: y, l: room(x - 8, T.side), r: room(innerWidth - 8 - x, T.side), d: room(innerHeight - 34 - y, T.down) }; if (this.tilt !== null) this.level = this.tilt; if (e.type === 'touchstart') this.on.down?.()
    }
    const x = p.clientX, y = p.clientY, m = x < t.x0 ? t.l : t.r; t.x0 = clamp(t.x0, x - m, x + m); t.u = T.up + T.more * this.slow; t.y0 = clamp(t.y0, y - t.d, y + t.u); t.dx = x - t.x0; t.dy = t.y0 - y   // the centre follows, so turning back is instant
  }
  /** tilt steering; false when the phone has no motion sensor or its owner says no. Must run inside a tap: iOS shows its question then */
  async tiltOn() {
    if (typeof DeviceOrientationEvent === 'undefined') return false
    try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false } catch { return false }
    this.mode = 'tilt'; this.level = 0; this.sense ||= addEventListener('deviceorientation', e => {
      if (e.beta === null || this.mode !== 'tilt') { if (this.tilt !== null) this.tilt = null; return }
      const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180, ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b) // world up seen from the device
      this.tilt = Math.asin(clamp(-(ux * Math.cos(a) - uy * Math.sin(a)), -1, 1))                                              // + = right side down
    }) || true; return true
  }
  tiltOff() { this.mode = 'touch'; this.tilt = null }
  /** first connected gamepad: left stick carves, right trigger or A punches, left trigger or B brakes */
  pad() {
    const p = navigator.getGamepads?.().find?.(p => p?.connected && p.mapping === 'standard'); this.gp = p || null; if (!p) return null
    const x = p.axes[0], b = i => p.buttons[i]?.value || 0, d = b(15) - b(14), q = { steer: d || Math.sign(x) * clamp((Math.abs(x) - .12) / .85) ** 1.4, punch: Math.max(b(7), b(0)), brake: Math.max(b(6), b(1)), go: p.buttons[0]?.pressed || p.buttons[9]?.pressed }
    if (q.go && !this.went) this.on.key?.('Enter'); this.went = q.go; return Math.abs(q.steer) + q.punch + q.brake > .02 ? q : null
  }
  /** v: speed now, for the finger that only rests: it gets the wheel rolling, then holds the speed */
  read(dt, v = 0) {
    const k = this.k, has = (...c) => c.some(x => k.has(x)), dir = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0), t = this.finger, tilt = this.mode === 'tilt' && this.tilt !== null, g = this.pad(), ease = (to, s) => this.steer += (to - this.steer) * (1 - Math.exp(-dt / s)); let punch = 0, brake = 0, soft = false
    if (t) { const q = thumb(t, !tilt); punch = q.punch; brake = q.brake; soft = punch > 0; if (punch || brake) t.set = 0; else { t.set ||= Math.max(v, TRAVEL.roll); punch = clamp((t.set - v) * .3, 0, .4) } if (!tilt && !dir) ease(q.steer, .04) }
    if (tilt && !dir) { const a = wrapAngle(this.tilt - (this.level || 0)); ease(Math.sign(a) * clamp((Math.abs(a) - .03) / .42, 0, .95), .06) }
    else if (g && !dir) ease(g.steer * .95, .05); else if (!t || dir) this.steer = keySteer(this.steer, dir, dt)
    if (g) { soft ||= g.punch > punch; punch = Math.max(punch, g.punch); brake = Math.max(brake, g.brake) }
    return { punch: has('ArrowUp', 'KeyW') ? 1 : punch, brake: has('ArrowDown', 'KeyS', 'Space') ? 1 : brake, steer: this.steer, soft }
  }
}
