// Keys, touch and tilt.
import { clamp } from './util.js'
/** a held key leans in slowly, so a tap is a small correction; letting go stands up quickly */
export const keySteer = (now, dir, dt) => { const rate = dir && dir * now >= 0 ? (Math.abs(now) < .4 ? 4.5 : 1.5) : 6; return now + clamp(dir - now, -rate * dt, rate * dt) }
export class Input {
  constructor(el) {
    this.k = new Set(); this.touch = new Map(); this.x0 = new Map(); this.drag = 0; this.steer = 0; this.tilt = 0; this.gyro = false; this.on = {}; this.phone = matchMedia('(pointer: coarse)').matches
    addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) { this.k.add(e.code); this.on.key?.(e.code, e) } }); addEventListener('keyup', e => this.k.delete(e.code)); addEventListener('blur', () => { this.k.clear(); this.touch.clear() })
    const t = e => { this.touch.clear(); for (const p of e.touches) { this.x0.has(p.identifier) || this.x0.set(p.identifier, p.clientX); this.touch.set(p.identifier, p.clientY < innerHeight / 2 ? 'punch' : 'brake'); this.drag = clamp((p.clientX - this.x0.get(p.identifier)) / (innerWidth * .22), -1, 1) } if (!e.touches.length) { this.x0.clear(); this.drag = 0 } }
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(n, e => { e.preventDefault(); const p = n === 'touchend' && e.changedTouches[0]; if (p) this.on.tap?.(p.clientX, p.clientY); t(e) }, { passive: false })
  }
  /** must run inside a tap: iOS shows its motion question then */
  async askTilt() {
    if (!this.phone || this.gyro || typeof DeviceOrientationEvent === 'undefined') return this.gyro
    try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false } catch { return false }
    addEventListener('deviceorientation', e => {
      if (e.beta === null) return; this.gyro = true
      const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180
      const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b)                         // world up seen from the device
      this.tilt = Math.asin(clamp(-(ux * Math.cos(a) - uy * Math.sin(a)), -1, 1))     // + = right side down
    }); return true
  }
  read(dt) {
    const k = this.k, has = (...c) => c.some(x => k.has(x)), t = [...this.touch.values()]; const dir = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0)
    let steer = this.steer = keySteer(this.steer, dir, dt)
    if (this.phone && !this.gyro && !dir) steer = this.drag                          // no motion sensor: slide the thumb sideways
    if (this.gyro && !dir) { const d = Math.sign(this.tilt) * Math.max(0, Math.abs(this.tilt) - .03); steer = clamp(d / .42, -1, 1) }
    return { punch: has('ArrowUp', 'KeyW') || t.includes('punch') ? 1 : 0, brake: has('ArrowDown', 'KeyS', 'Space') || t.includes('brake') ? 1 : 0, steer }
  }
}
