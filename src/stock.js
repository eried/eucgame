// The first picture comes as soon as what it shows is ready. Everything else a game needs is only noted while loading, and made ready one thing after the other while you look at the phone.
// Making one ready is the slow part of a start: three.js writes a program for it, the graphics card translates it. A thing that is not ready yet is left out of the picture.
const PMREM = o => /^PMREM/.test(o.material.name) || o.context.textures?.some(t => /^PMREM/.test(t.name))   // the soft light of the sky is worked out only once, so its programs cannot wait
export class Stock {
  /** rank: how soon a thing is wanted. 0 with the first picture, higher later */
  constructor(renderer, scene, rank, sight = 2) {
    this.r = renderer; this.scene = scene; this.rank = rank; this.list = new Map(); this.open = this.made = 0; this.note = this.now = false; const B = renderer.backend, GL = B.isWebGLBackend, U = B.device ? B.pipelineUtils : GL && B.parallel && B, own = U && U.createRenderPipeline, R = renderer
    // note: only write down. now: what is in the picture is made at once, up to the rank sight
    this.on = !!own && ['_renderObjectDirect', '_beginPreCompile', '_finishPreCompile', '_getPrecompilationState', '_objects', '_nodes', '_geometries', '_bindings', '_pipelines'].every(k => R[k]); if (!this.on) return
    const wait = new Map()      // WebGL: a program the card still translates. To draw with it would stop everything until it is done: 26 seconds at the start
    const begin = (o, l) => { if (!GL) return own.call(U, o, l); const p = o.pipeline; wait.set(p, 0); own.call(U, o, l); l[l.length - 1] = l[l.length - 1].then(() => { const end = wait.get(p); wait.delete(p); if (end) end() }) }
    if (GL) { const paint = B.draw; B.draw = function (o, info) { if (wait.size && wait.has(o.pipeline)) return; return paint.call(B, o, info) }; const destroy = B.destroyPipeline; B.destroyPipeline = p => { wait.has(p) ? wait.set(p, () => destroy.call(B, p)) : destroy.call(B, p) } /* thrown away before it was ready: three.js would ask for its state for ever */ }
    U.createRenderPipeline = (o, list) => { if (PMREM(o)) return own.call(U, o, GL ? null : list || null); const l = list || [], n = l.length; begin(o, l); if (list) return; this.made += l.length - n; this.open += l.length - n; for (const p of l) p.then(() => { this.open-- }) }
    const draw = R._renderObjectDirect; R._renderObjectDirect = (object, material, sc, camera, lightsNode, group, clippingContext, passId) => {
      if (sc === scene && (this.note || this.list.size)) {
        if (material.isShadowPassMaterial) { if (this.note) return } else { const k = `${object.id} ${material.id} ${material.side} ${passId || ''} ${R._currentRenderContext.id}`; const q = this.list.get(k); if (q) { if (!this.now || q.rank > sight) return; this.list.delete(k) }
          if (this.note) { this.list.set(k, { object, material, side: material.side, scene: sc, camera, lightsNode, group, clippingContext, passId, renderContext: R._currentRenderContext, precompilationState: R._getPrecompilationState(), lights: lightsNode.getLights().slice(), rank: rank(object) }); return } } }
      return draw.call(R, object, material, sc, camera, lightsNode, group, clippingContext, passId) }
  }
  /** pictures drawn in f are not drawn: what is in them is noted */
  async noted(f) { this.note = true; try { await f() } finally { this.note = false } this.list = new Map([...this.list].sort((a, b) => a[1].rank - b[1].rank)) }
  /** is everything up to this rank ready? */
  has(rank = 9) { if (!this.on) return true; if (!this.list.size) return !this.open; return this.list.values().next().value.rank > rank && !this.open }
  /** works for ms milliseconds at what is wanted next, at least on one thing. Not too many at once for the card */
  work(ms = 0, rank = 9) { if (!this.on || !this.list.size) return; const end = performance.now() + ms; for (const [k, q] of this.list) { if (q.rank > rank || this.open >= 6) return; this.list.delete(k); this.make(q); if (performance.now() >= end) return } }
  /** all of it up to this rank at once, without waiting for the card */
  ask(rank) { for (const [k, q] of this.list) { if (q.rank > rank) return; this.list.delete(k); this.make(q) } }
  /** the same as renderer.compileAsync does for one thing */
  make(q) {
    const R = this.r, s = q.precompilationState, l = [], L = q.lightsNode, was = L.getLights(); s.item = q; R._beginPreCompile(s); L.setLights(q.lights)      // after a picture its lights are gone
    try { const o = R._objects.get(q.object, q.material, q.scene, q.camera, q.lightsNode, q.renderContext, q.clippingContext, q.passId); o.drawRange = q.object.geometry.drawRange; o.group = q.group; R._nodes.updateBefore(o); R._geometries.updateForRender(o); R._nodes.updateForRender(o); R._bindings.updateForRender(o); R._pipelines.getForRender(o, l); R._nodes.updateAfter(o) } finally { L.setLights(was); R._finishPreCompile() }
    this.open += l.length; for (const p of l) p.then(() => { this.open-- })
  }
  /** all of it up to this rank, as fast as it goes */
  async all(rank = 9) { while (!this.has(rank)) { this.work(30, rank); await new Promise(r => setTimeout(r, 4)) } }
}
