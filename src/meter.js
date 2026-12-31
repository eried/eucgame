// Frame meter (key F) and the benchmark (?bench).
import * as THREE from 'three/webgpu'
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0 }
export class Meter {
  constructor(renderer, el, post, tier) { Object.assign(this, { renderer, el, post, tier }); this.f = []; this.g = []; this.c = []; this.on = false; this.busy = false; this.n = 0; this.scale = 1; this.slow = 0; this.fixed = false; try { this.timer = new THREE.GPUTimer(renderer) } catch { this.timer = null }
    const i = renderer.backend.device?.adapterInfo; this.gpu = i ? [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' ') : 'WebGL 2 (no WebGPU)' }
  toggle(v = !this.on) { this.on = v; this.el.hidden = !v }
  begin() { this.t0 = performance.now(); this.timing = this.timer && !this.busy; if (this.timing) this.timer.begin() }
  end(ms) {
    this.cpu = performance.now() - this.t0; this.c.push(this.cpu); if (this.c.length > 6000) this.c.shift()
    if (this.timing) { this.busy = true; Promise.resolve(this.timer.end()).then(r => { this.busy = false; if (r?.delta) { this.g.push(r.delta); if (this.g.length > 4000) this.g.shift() } }, () => { this.timer = null }) }
    if (!(ms > 0)) return; this.f.push(ms); if (this.f.length > 6000) this.f.shift(); this.n++
    if (!this.fixed && this.n % 45 === 0) { // hold 55+ fps by drawing fewer pixels
      const a = pct(this.f.slice(-45), .5), g = this.g.length ? this.g.at(-1) : 0; let s = this.scale // the middle frame: one hitch does not count
      if (a > 18.5 && !(g && g < 11)) { if (this.low && ++this.vain > 2 && a > this.low * .93) { s = 1; this.vain = -40 } else if ((this.vain ??= 0) >= 0) { this.low ||= a; s = Math.max(.55, s - .08) } else this.vain++ } // fewer pixels did not help (a 30 fps power saver, a slow processor): full size again
      else { this.low = 0; this.vain = Math.min(0, this.vain || 0); if (a < 17.8 && (g ? g < Math.min(11, a * .8) : a < 10 || this.n % 495 === 0)) s = Math.min(1, s + .04) }
      if (s !== this.scale) { this.scale = s; this.post.scale(s) }
    }
    if (this.on && this.n % 15 === 0) { const l = this.f.slice(-90), a = l.reduce((x, y) => x + y, 0) / l.length, s = this.size(); this.el.textContent = `${(1000 / a).toFixed(0)} fps   ${a.toFixed(1)} ms\ngpu ${this.g.length ? this.g.at(-1).toFixed(1) + ' ms' : 'n/a'}   cpu ${this.cpu.toFixed(1)} ms\n${s}   ${this.tier}\n${this.gpu}` }
  }
  size() { const v = this.renderer.getDrawingBufferSize(new THREE.Vector2()); return `${Math.round(v.x * this.scale)}x${Math.round(v.y * this.scale)}` }
}
/** rides one stretch on autopilot at full resolution and reports; the result is also in window.benchResult */
export async function bench({ S, start, meter, tier, el, seconds }) {
  meter.fixed = true; meter.toggle(false); await new Promise(r => setTimeout(r, 1500)); S.auto = true; start(); await new Promise(r => setTimeout(r, 3000)); meter.f.length = meter.g.length = meter.c.length = 0; const t0 = performance.now(); await new Promise(r => setTimeout(r, seconds * 1000))
  const f = meter.f.slice(), g = meter.g.slice(), avg = f.reduce((a, b) => a + b, 0) / f.length, res = { gpu: meter.gpu, size: meter.size(), tier, seconds: +((performance.now() - t0) / 1000).toFixed(1), frames: f.length, fps: +(1000 / avg).toFixed(1), low1: +(1000 / pct(f, .99)).toFixed(1), worstMs: +Math.max(...f).toFixed(1), gpuMs: g.length ? +(g.reduce((a, b) => a + b, 0) / g.length).toFixed(2) : null, gpuMs99: g.length ? +pct(g, .99).toFixed(2) : null, cpuMs: +(meter.c.reduce((a, b) => a + b, 0) / Math.max(1, meter.c.length)).toFixed(2), cpuMs99: +pct(meter.c, .99).toFixed(2), calls: meter.renderer.info.render.drawCalls, triangles: meter.renderer.info.render.triangles, browser: navigator.userAgent.match(/Chrome\/[\d.]+|Version\/[\d.]+ .*Safari/)?.[0] }
  window.benchResult = res; console.log('BENCH ' + JSON.stringify(res)); el.hidden = false; el.style.fontSize = '15px'
  el.textContent = `Benchmark\n${res.fps} fps average, ${res.low1} fps 1% low\nGraphics chip ${res.gpuMs ?? 'n/a'} ms a frame, ${res.gpuMs99 ?? 'n/a'} ms at 99%\nProcessor ${res.cpuMs} ms a frame, ${res.cpuMs99} ms at 99%\nTrack ${new URLSearchParams(location.search).get('track') || 'as saved'}, ${res.calls} draws, ${Math.round(res.triangles / 1000)} thousand triangles\n${res.size}, ${tier} quality, ${res.seconds} s\n${res.gpu}`; S.auto = true
}
