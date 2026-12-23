// Keys and touch. Left thumb: slide sideways to carve. Right thumb: up punches, down brakes, further is stronger. Or tilt the phone to carve.
import { clamp } from './util.js'
/** a held key leans in slowly, so a tap is a small correction; letting go stands up quickly */
export const keySteer = (now, dir, dt) => { const rate = dir && dir * now >= 0 ? (Math.abs(now) < .4 ? 4.5 : 1.5) : 6; return now + clamp(dir - now, -rate * dt, rate * dt) }
/** thumb travel to steering: fine near the middle, full at the end */
export const thumbSteer = d => { const a = Math.min(1, Math.abs(d)), k = Math.max(0, a - .06) / .94; return Math.sign(d) * (.55 * k + .45 * k * k) }
/** height over the middle of the pedal, in half pedals: up = punch, down = brake */
export const thumbPedal = d => { const a = clamp((Math.abs(d) - .12) / .5); return Math.sign(d) * a }
export class Input {
  constructor(el, pad = document.getElementById('steer'), pedal = document.getElementById('pedal')) {
    this.k = new Set(); this.mode = 'touch'; this.tilt = null; this.steer = 0; this.slide = null; this.foot = 0; this.on = {}; this.pad = pad; this.pedal = pedal; let left = null, right = null // {id, x0}: the thumbs in use
    if (matchMedia('(pointer: coarse)').matches) document.documentElement.classList.add('touch')
    addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) { this.k.add(e.code); this.on.key?.(e.code, e) } }); addEventListener('keyup', e => this.k.delete(e.code))
    const drop = () => { left = right = this.slide = null; this.foot = 0; this.paint() }; addEventListener('blur', () => { this.k.clear(); drop() })
    const move = e => {
      document.documentElement.classList.add('touch'); const T = [...e.targetTouches]; if (left && !T.some(p => p.identifier === left.id)) left = null; if (right && !T.some(p => p.identifier === right.id)) right = null
      for (const p of T) { if (left?.id === p.identifier || right?.id === p.identifier) continue; if (this.tilt === null && p.clientX < innerWidth / 2) left ||= { id: p.identifier, x0: p.clientX, y0: p.clientY }; else right ||= { id: p.identifier } }
      this.slide = null; this.foot = 0
      for (const p of T) {
        if (left?.id === p.identifier) { const R = this.reach(), d = p.clientX - left.x0; if (Math.abs(d) > R) left.x0 = p.clientX - Math.sign(d) * R; this.slide = clamp((p.clientX - left.x0) / R, -1, 1); this.at = left }   // the middle follows, so turning back is instant
        if (right?.id === p.identifier) { const b = pedal.getBoundingClientRect(); this.foot = thumbPedal((b.top + b.height / 2 - p.clientY) / (b.height / 2)) }
      } this.paint()
    }
    for (const n of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) el.addEventListener(n, e => { e.preventDefault(); const p = n === 'touchend' && e.changedTouches[0]; if (p) this.on.tap?.(p.clientX, p.clientY); move(e) }, { passive: false })
  }
  /** tilt steering; false when the phone has no motion sensor or its owner says no. Must run inside a tap: iOS shows its question then */
  async tiltOn() {
    if (typeof DeviceOrientationEvent === 'undefined') return false
    try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return false } catch { return false }
    this.mode = 'tilt'; this.sense ||= addEventListener('deviceorientation', e => {
      if (e.beta === null || this.mode !== 'tilt') { if (this.tilt !== null) { this.tilt = null; document.documentElement.classList.remove('tilt') } return }
      const b = e.beta * Math.PI / 180, g = e.gamma * Math.PI / 180, a = (screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI / 180
      const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b); if (this.tilt === null) document.documentElement.classList.add('tilt')     // world up seen from the device
      this.tilt = Math.asin(clamp(-(ux * Math.cos(a) - uy * Math.sin(a)), -1, 1))                                              // + = right side down
    }) || true; return true
  }
  tiltOff() { this.mode = 'touch'; this.tilt = null; document.documentElement.classList.remove('tilt') }
  reach() { return Math.max(30, (this.pad.offsetWidth - this.pad.offsetHeight) / 2) }
  /** the pad slides under the thumb, the pedal lights up */
  paint() {
    const s = this.pad.style, on = this.slide !== null; this.pad.classList.toggle('on', on); s.setProperty('--x', on ? this.slide * this.reach() + 'px' : '0px')
    if (on) { const w = this.pad.offsetWidth / 2, h = this.pad.offsetHeight / 2, x = clamp(this.at.x0, w + 6, innerWidth / 2 + w * .4), y = clamp(this.at.y0, h + 6, innerHeight - h - 6); s.transform = `translate(${x - this.pad.offsetLeft - w}px, ${y - this.pad.offsetTop - h}px)` } else s.transform = ''
    this.pedal.style.setProperty('--up', Math.max(0, this.foot)); this.pedal.style.setProperty('--down', Math.max(0, -this.foot))
  }
  read(dt) {
    const k = this.k, has = (...c) => c.some(x => k.has(x)), dir = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA') ? 1 : 0)
    if (this.tilt !== null && this.mode === 'tilt' && !dir) this.steer = clamp(Math.sign(this.tilt) * Math.max(0, Math.abs(this.tilt) - .03) / .42, -1, 1)
    else this.steer = this.slide !== null && !dir ? this.steer + (thumbSteer(this.slide) - this.steer) * (1 - Math.exp(-16 * dt)) : keySteer(this.steer, dir, dt)
    return { punch: has('ArrowUp', 'KeyW') ? 1 : Math.max(0, this.foot), brake: has('ArrowDown', 'KeyS', 'Space') ? 1 : Math.max(0, -this.foot), steer: this.steer }
  }
}
