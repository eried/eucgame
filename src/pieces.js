// Many pieces of ground in one go. Every mesh costs the processor of a phone as much as a car does, so the land, its verge and the road are put together into a few big ones,
// and every picture says which pieces of them are drawn, and how fine. The card gets the same triangles; the processor does the book-keeping once in place of fifty times.
import * as THREE from 'three/webgpu'
const nearer = (a, b) => a.d - b.d, FULL = 65535, P9 = new THREE.Matrix4(), F9 = new THREE.Frustum(), all = []
let can = false
/** once, after the renderer is there. three.js can draw many parts of one mesh, but only for its own BatchedMesh, whose shaders need a matrix for each: ours pass for one just while they are drawn */
export function ready(renderer) {
  const b = renderer.backend; if (!b.isWebGPUBackend || can) return; can = true
  const draw = b.draw; b.draw = function (ro, info) { const o = ro.object; if (!o.pieces) return draw.call(this, ro, info); o.isBatchedMesh = true; try { return draw.call(this, ro, info) } finally { o.isBatchedMesh = false } }
}
/** parts: [{ geo with its attributes, idx: its triangles, from: where each version of them begins, near first }], set: what to do with every mesh */
export function pack(group, material, parts, set) {
  const own = parts.filter(p => p.idx.length).map(p => { const from = p.from || [0, p.idx.length]; p.geo.boundingSphere || p.geo.computeBoundingSphere(); return { ...p, from, ball: p.geo.boundingSphere, box: p.box, n: p.geo.attributes.position.count } })
  if (!can) { for (const p of own) { p.geo.setIndex(new THREE.BufferAttribute(p.idx, 1)); const m = new THREE.Mesh(p.geo, material); set(m); m.matrixAutoUpdate = false; group.add(m) } all.push({ own }); return }
  const lots = []; for (const p of own) { let l = lots.at(-1); if (!l || l.n + p.n > FULL) lots.push(l = { n: 0, i: 0, own: [] }); p.v0 = l.n; p.i0 = l.i; l.n += p.n; l.i += p.idx.length; l.own.push(p) }
  for (const l of lots) {
    const geo = new THREE.BufferGeometry(), idx = new Uint16Array(l.i); for (const p of l.own) for (let k = 0; k < p.idx.length; k++) idx[p.i0 + k] = p.idx[k] + p.v0
    for (const [k, a] of Object.entries(l.own[0].geo.attributes)) { const b = new Float32Array(l.n * a.itemSize); for (const p of l.own) b.set(p.geo.attributes[k].array, p.v0 * a.itemSize); geo.setAttribute(k, new THREE.BufferAttribute(b, a.itemSize)) }
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); const m = new THREE.Mesh(geo, material), n = l.own.length; set(m); m.frustumCulled = m.matrixAutoUpdate = false; m.pieces = l.own
    Object.assign(m, { isBatchedMesh: false, _mergedDrawStarts: new Uint32Array(n), _mergedDrawCounts: new Uint32Array(n), _mergedDrawInstanceCounts: new Uint32Array(n).fill(1), _mergedDrawCount: 0, _multiDrawBytesPerElement: 1 }); group.add(m); all.push({ own: l.own, m }); for (const p of l.own) p.geo = null
  }
}
/** what is in sight, and how fine: fewer triangles far away. reach: 1 as built, .6 sooner. whole: everything and all of it fine, for the big shadow map */
export function choose(camera, reach, whole) {
  if (!all.length) return; camera.updateMatrixWorld(); F9.setFromProjectionMatrix(P9.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem); const { x, z } = camera.position
  for (const { own, m } of all) { let n = 0; if (m) { for (const p of own) p.d = Math.hypot(p.ball.center.x - x, p.ball.center.z - z) - p.ball.radius - (p.lead || 0); own.sort(nearer) }      /* the near ones first: what they hide is not painted at all */
    for (const p of own) { let k = 0; if (p.box && !whole) { const [x0, z0, size] = p.box, d = Math.hypot(Math.max(0, x0 - x, x - x0 - size), Math.max(0, z0 - z, z - z0 - size)) / reach; k = d < 70 ? 0 : d < 180 ? 1 : d < 450 ? 2 : 3 }
      const a = p.from[k], c = p.from[k + 1] - a; if (!m) { if (p.box) p.geo.setDrawRange(a, c); continue } if (!c || !whole && !F9.intersectsSphere(p.ball)) continue; m._mergedDrawStarts[n] = p.i0 + a; m._mergedDrawCounts[n++] = c }
    if (m) { m._mergedDrawCount = n; m.visible = n > 0 } }
}
