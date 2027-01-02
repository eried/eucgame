// Frame meter (key F) and the benchmark (?bench).
import * as THREE from 'three/webgpu'
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0 }
export class Meter {
  constructor(renderer, el, post, tier) { Object.assign(this, { renderer, el, post, tier }); this.f = []; this.g = []; this.c = []; this.on = false; this.busy = false; this.n = 0; this.scale = 1; this.slow = 0; this.odd = 0; this.fixed = false; try { this.timer = new THREE.GPUTimer(renderer) } catch { this.timer = null }
    const i = renderer.backend.device?.adapterInfo; this.gpu = i ? [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' ') : 'WebGL 2 (no WebGPU)' }
  /** the menu is always drawn in full: how coarse the ride had to become must not stay with it. Back on the road the ride's own measure counts again */
  rest(v) { if (v === !!this.resting || this.fixed) return; this.resting = v; this.post.scale(v ? 1 : this.scale) }
  toggle(v = !this.on) { this.on = v; this.el.hidden = !v }
  begin() { this.t0 = performance.now(); this.timing = this.timer && !this.busy; if (this.timing) this.timer.begin() }
  end(ms) {
    this.cpu = performance.now() - this.t0; this.c.push(this.cpu); if (this.c.length > 6000) this.c.shift()
    if (this.timing) { this.busy = true; Promise.resolve(this.timer.end()).then(r => { this.busy = false; if (r?.delta) { if (r.delta > 30 && r.delta > 1.5 * pct(this.f.slice(-45), .5)) { if (++this.odd > 20) { this.timer = null; this.g.length = 0 } return } this.odd = 0; /* some phones (PowerVR) count a frame several times over: with that the picture, once it had been made coarser, never became sharp again */ this.g.push(r.delta); if (this.g.length > 4000) this.g.shift() } }, () => { this.timer = null }) }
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
  window.benchResult = res; console.log('BENCH ' + JSON.stringify(res)); el.hidden = false; Object.assign(el.style, { fontSize: '13px', left: '8px', right: '8px', top: '8px', whiteSpace: 'pre-wrap' })
  el.textContent = `Benchmark\n${res.fps} fps average, ${res.low1} fps 1% low\nGraphics chip ${res.gpuMs ?? 'n/a'} ms a frame, ${res.gpuMs99 ?? 'n/a'} ms at 99%\nProcessor ${res.cpuMs} ms a frame, ${res.cpuMs99} ms at 99%\nTrack ${new URLSearchParams(location.search).get('track') || 'as saved'}, ${res.calls} draws, ${Math.round(res.triangles / 1000)} thousand triangles\n${res.size}, ${tier} quality, ${res.seconds} s\n${res.gpu}\n\nNow testing what costs the most, 30 s more ...`; const head = el.textContent.split('\n\n')[0]; try { res.parts = await probe(meter); console.log('PARTS ' + JSON.stringify(res.parts)); el.textContent = head + '\n\n' + res.parts.map(([n, ms]) => `${ms.toFixed(1).padStart(6)} ms  ${n}`).join('\n') + '\n\nDone. Please send a screenshot.' } catch (e) { el.textContent = head + '\n\n' + e.message } S.auto = true
}
/** what a picture costs without one of its parts: the same view drawn again and again, each time until the graphics chip says it is done. That also works where its own clock is wrong */
async function probe(meter) {
  const g = window.game, r = meter.renderer, queue = r.backend.device?.queue, scene = (o => { while (o.parent) o = o.parent; return o })(g.me.w.root); if (!queue) return [['not possible with WebGL', 0]]
  const was = r.getAnimationLoop?.() ?? null, sets = { grass: [], leaves: [], trunks: [], ground: [], clothes: [], wheels: [], cars: [], rest: [] }, small = [], woods = new Set(); for (const h of g.flora?.herds || []) for (const m of [...h.L || [], ...h.N || []]) woods.add(m); r.setAnimationLoop(null)
  const riders = new Set(); const wheels = new Set(), cars = new Set(); for (const p of [g.me, g.foe]) { p?.mesh?.group?.traverse(q => riders.add(q)); p?.w?.root?.traverse(q => wheels.add(q)) } for (const c of g.traffic?.cars || []) c.o?.traverse(q => cars.add(q))
  scene.traverse(o => { if (o.isLight && o.shadow?.autoUpdate) small.push(o.shadow); if (!o.isMesh) return; const up = o.parent?.name; sets[wheels.has(o) ? 'wheels' : riders.has(o) ? 'clothes' : cars.has(o) ? 'cars' : o.material?.name === 'grass' ? 'grass' : woods.has(o) ? (o.material?.isMeshLambertNodeMaterial ? 'leaves' : 'trunks') : up === 'land' || up === 'road' ? 'ground' : 'rest'].push(o) })
  /* four pictures in a row, then the wait: so the time the browser takes to say it is done counts only a quarter. Every one is a new picture to three.js, or it leaves out the shadows and the passes it has drawn already */
  const fresh = () => r._nodes?.nodeFrame?.update(), K = 4, run = async (f, n = 9) => { const l = []; own = []; for (let i = 0; i < n; i++) { await new Promise(requestAnimationFrame); const t = performance.now(); for (let k = 0; k < K; k++) { fresh(); f() } own.push((performance.now() - t) / K); await queue.onSubmittedWorkDone(); if (i > 1) l.push((performance.now() - t) / K) } return pct(l, .5) }
  let own = []; const cost = n => run(() => g.draw(1 / 60), n)
  const without = async list => { const old = list.map(o => o.layers.mask); list.forEach(o => { o.layers.mask = 0 }); const c = await cost(); list.forEach((o, i) => { o.layers.mask = old[i] }); return c }
  await cost(14); const out = [], all = Object.values(sets).flat(), base = [await cost()], cpu = pct(own, .5)
  const t = async (name, f) => { const c = await f(); base.push(await cost()); out.push([name, c]) }
  for (const k in sets) if (sets[k].length) await t('without ' + k, () => without(sets[k]))
  { /* what of the leaves it is: the light on them, their holes, or the trees far off */ const l = sets.leaves, m = l.map(o => o.material), swap = (name, f) => t(name, async () => { const made = new Map(); l.forEach(o => { const q = o.material; if (!made.has(q)) { const b = new THREE.MeshBasicNodeMaterial({ side: q.side, color: 0x1c2a12 }); b.positionNode = q.positionNode; f(b, q); made.set(q, b) } o.material = made.get(q) }); await cost(4); const v = await cost(); l.forEach((o, i) => { o.material = m[i] }); return v })
    if (l.length) { await swap('leaves in one plain colour', (b, q) => { b.opacityNode = q.opacityNode; b.alphaTestNode = q.alphaTestNode; b.alphaTest = q.alphaTest; b.alphaToCoverage = q.alphaToCoverage; b.transparent = q.transparent }); await swap('leaves as full cards', () => {}); const far = []; for (const h of g.flora.herds) h.L.forEach((o, k) => k > 1 && sets.leaves.includes(o) && far.push(o)); await t('without leaves far off', () => without(far)) } }
  await t('without small shadow', async () => { small.forEach(s => { s.autoUpdate = false }); const c = await cost(); small.forEach(s => { s.autoUpdate = true }); return c })
  await t('only sky and effects', () => without(all))
  { const q = g.post.pass.renderTarget, n = q.samples; if (n > 1) { await t('without smooth edges', async () => { q.samples = 0; q.dispose(); await cost(3); return cost() }); q.samples = n; q.dispose(); await cost(3) } }
  for (const k of [.75, .5]) await t(k * 100 + ' % resolution', async () => { g.post.scale(k); const c = await cost(); g.post.scale(1); return c })
  /* an effect is left out by not drawing it again: its last picture stays in place */ const still = async (name, o) => { if (!o) return; if (o.isRTTNode) { await t('without ' + name, async () => { o.autoUpdate = false; const c = await cost(); o.autoUpdate = true; return c }) } else { const f = o.updateBefore; await t('without ' + name, async () => { o.updateBefore = () => {}; const c = await cost(); delete o.updateBefore; if (o.updateBefore !== f) o.updateBefore = f; return c }) } }
  await still('glow', g.post.bloom); if (g.post.lit?.isRTTNode) await still('edge smoothing', g.post.lit); await still('motion blur and smoothing', g.post.B); await still('speed of every pixel', g.post.V)
  r.setAnimationLoop(was); return [['everything', pct(base, .5)], ['of that the processor', cpu], ...out]
}
