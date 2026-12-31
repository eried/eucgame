// The start of a race: 3, 2, 1 painted on the road in front of you, in the letters of START and FINISH. The wheel wears the last one off as it rolls over it.
import * as THREE from 'three/webgpu'
import { attribute, dFdx, dFdy, float, mix, positionWorld, smoothstep, texture, uniform, varying, vec2, vec3 } from 'three/tsl'
import * as R from './road.js'

const WIDE = 2.7, LONG = 7.4, AHEAD = 3.4, NX = 8, NZ = 18       // metres: a number, long because it is seen from low behind, and how far in front of you it begins

function sheet() {
  const S = 256, H = 512, c = document.createElement('canvas'); c.width = S * 3; c.height = H; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.font = '300px Russo, Roboto, sans-serif'; g.textAlign = 'center'
  for (const n of [1, 2, 3]) { const m = g.measureText(n), w = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h = m.actualBoundingBoxAscent; g.save(); g.translate((n - .5) * S, H - 26); g.scale((n === 1 ? .62 : .84) * S / w, (H - 52) / h); g.fillText(n, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, 0); g.restore() }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t
}

export class Countdown {
  constructor(scene, noise) {
    const g = this.g = new THREE.BufferGeometry(), n = (NX + 1) * (NZ + 1), uv = new Float32Array(n * 2), ix = []; this.p = new Float32Array(n * 3); this.up = new Float32Array(n * 3).map((_, i) => i % 3 === 1 ? 1 : 0)
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) { const o = j * (NX + 1) + i; uv.set([i / NX, j / NZ], o * 2); if (i < NX && j < NZ) ix.push(o, o + 1, o + NX + 1, o + 1, o + NX + 2, o + NX + 1) }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.up, 3)); g.setAttribute('at', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix)
    const k = this.k = uniform(0), wet = this.wet = uniform(0), gone = this.gone = uniform(0), on = this.on = uniform(0), at = varying(attribute('at', 'vec2')), p = positionWorld.xz
    const cell = vec2(at.x.clamp(.004, .996).add(k).div(3), at.y), ink = texture(sheet(), cell).grad(dFdx(at).mul(vec2(1 / 3, 1)), dFdy(at).mul(vec2(1 / 3, 1))).a, fine = texture(noise, p.mul(1 / .55)).r, big = texture(noise, p.mul(1 / 2.7)).g
    const worn = smoothstep(-.10, .10, fine.mul(.55).add(big.mul(.45)).sub(mix(float(.37), float(1.1), gone.sub(at.y.mul(.55)).clamp(0, 1))))      // old road shows through; from the near end it is rubbed off
    const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -12, roughness: .8, metalness: 0 })
    m.colorNode = vec3(.76, .74, .68).mul(fine.mul(.4).add(.72)).mul(wet.mul(.5).add(1)); m.opacityNode = ink.mul(worn).mul(on).mul(.94)
    m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor      // the picture's fourth number belongs to the blur
    const o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 2; o.visible = false; o.name = 'countdown'; scene.add(o)
  }
  /** r: who rides. The numbers lie before the wheel, following the road */
  lay(r) {
    this.s = r.s + AHEAD; const f = {}; for (let j = 0; j <= NZ; j++) { R.frame(this.s + j / NZ * LONG, f); for (let i = 0; i <= NX; i++) { const b = r.lat + (i / NX - .5) * WIDE, x = f.x - f.tz * b, z = f.z + f.tx * b; this.p.set([x, R.height(x, z) + .012, z], (j * (NX + 1) + i) * 3) } }
    this.g.attributes.position.needsUpdate = true
  }
  /** n: 3, 2 or 1 */
  show(n, r) { if (!this.o.visible) this.lay(r); this.n = n; this.t = 0; this.k.value = n - 1; this.gone.value = 0; this.wet.value = 1; this.on.value = 0; this.o.visible = true }
  hide() { this.o.visible = false }
  step(dt, r, go) {
    if (!this.o.visible) return; this.t += dt; this.on.value = Math.min(1, this.t / .07); this.wet.value = Math.exp(-this.t * 6)
    if (go) { let d = r.s - this.s; if (d < -R.N / 2) d += R.N; if (d > R.N / 2) d -= R.N; this.gone.value = Math.max(this.gone.value, (d + 1.5) / LONG * 1.5); if (this.gone.value > 1.6) this.hide() }
  }
}
