// The dark where a thing touches the ground: under cars and wheels, around hooves, posts and trunks, along the foot of every house. Flat patches that lie on the land and only take light away.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, exp, float, length, max, min, mix, positionWorld, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
/** one material for all. c: where in the patch, and half its core; e: how soft its edge, how dark */
export const contactMaterial = () => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 }), c = varying(attribute('c', 'vec4')), e = varying(attribute('e', 'vec2')), q = abs(c.xy).sub(c.zw), d = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)), k = smoothstep(e.x, e.x.mul(-.35), d)
  // a lamp on wheels does the opposite: e.y below 0 is how strong it is, c is metres to the side and ahead, half the way between two lamps, and how far it reaches. The picture under it is multiplied, so tarmac stays dark and snow shines
  const away = length(positionWorld.sub(cameraPosition)), dark = k.mul(k.add(.6).div(1.6)).mul(e.y).mul(smoothstep(95, 60, away)), f = c.y.max(0), wide = f.mul(.17).add(.38), one = s => { const u = c.x.add(c.z.mul(s)).div(wide); return exp(u.mul(u).negate()) }
  const beam = one(-1).add(one(1)).mul(smoothstep(.2, 3.2, f)).mul(smoothstep(c.w, c.w.mul(.35), f)).mul(float(3.2).div(f.add(3.2))).mul(e.y).mul(smoothstep(170, 110, away)), lit = step(e.y, 0)
  m.colorNode = vec3(0); m.outputNode = vec4(mix(vec3(dark), vec3(2.0, 1.15, .66).mul(beam) /* the night is blue or green: a warm lamp adds more of what it lacks */, lit), 1); m.side = THREE.DoubleSide
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.OneMinusSrcColorFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m      // the fourth number of the picture belongs to the blur and the wet road
}
/** lists of corners become something to draw */
export function contactGeometry(p, c, e) { const g = new THREE.BufferGeometry(), n = p.length / 12, ix = new Uint32Array(n * 6); for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) ix[k * 6 + i] = k * 4 + [0, 2, 1, 0, 3, 2][i]; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('c', new THREE.BufferAttribute(c, 4)); g.setAttribute('e', new THREE.BufferAttribute(e, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g }

/** those that move, new every picture */
export class Contacts {
  constructor(scene, material, ground, most = 260) {
    this.ground = ground; this.most = most; this.n = 0; const g = this.g = contactGeometry(this.p = new Float32Array(most * 12), this.c = new Float32Array(most * 16), this.e = new Float32Array(most * 8)); g.setDrawRange(0, 6)
    const o = this.o = new THREE.Mesh(g, material); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 1; o.name = 'contacts'; scene.add(o)
  }
  /** x, y, z: where it stands, h: which way it looks, hw, hl: half its width and length, soft: how far the dark reaches beyond, dark: 0 to 1 */
  put(x, y, z, h, hw, hl, soft, dark) {
    if (this.n >= this.most || dark < .02) return; const i = this.n++, s = Math.sin(h), k = Math.cos(h), W = hw + soft, L = hl + soft, small = W < .4 && L < .4, g0 = small ? this.ground(x, z) : 0
    for (let q = 0; q < 4; q++) { const a = (q === 1 || q === 2 ? 1 : -1) * W, b = (q > 1 ? 1 : -1) * L, px = x + a * k + b * s, pz = z + a * s - b * k, o = i * 4 + q, g = small ? g0 : this.ground(px, pz); this.p[o * 3] = px; this.p[o * 3 + 1] = (Math.abs(g - y) < .9 ? g : y) + .02; this.p[o * 3 + 2] = pz; this.c[o * 4] = a; this.c[o * 4 + 1] = b; this.c[o * 4 + 2] = hw; this.c[o * 4 + 3] = hl; this.e[o * 2] = soft; this.e[o * 2 + 1] = dark }
  }
  /** the light of a lamp on the ground ahead. y: the road there, h: which way, apart: half the way between two lamps, far: metres, strong: how many times brighter; lamps: what already shines on a place */
  beam(x, y, z, h, apart, far, strong, lamps) {
    const s = Math.sin(h), k = Math.cos(h), at = [0, .14, .3, .5, .72, 1].map(q => q * far), W = f => (apart + f * .36 + .9), end = at.map(f => { const px = x + f * s, pz = z - f * k; return -strong / (1 + 9 * lamps(px, pz)) })
    const mid = at.map((f, j) => { const g = this.ground(x + f * s, z - f * k); return Math.abs(g - y) < f * .3 + .6 ? g : y })
    for (let j = 0; j < 10 && this.n < this.most; j++) { const i = this.n++, side = j % 2 ? 1 : -1, row = j >> 1; for (let q = 0; q < 4; q++) { const e = q > 1 ? row + 1 : row, f = at[e], out = (q === 1 || q === 2) === (side > 0), a = out ? side * W(f) : 0, px = x + a * k + f * s, pz = z + a * s - f * k, o = i * 4 + q, g = out ? clamp(this.ground(px, pz), mid[e] - 1.2, mid[e] + 1.2) : mid[e]; this.p[o * 3] = px; this.p[o * 3 + 1] = g + .03 + Math.min(.16, f * .016) /* a little above, or it dips into the kerb */; this.p[o * 3 + 2] = pz; this.c[o * 4] = a; this.c[o * 4 + 1] = f; this.c[o * 4 + 2] = apart; this.c[o * 4 + 3] = far; this.e[o * 2] = 1; this.e[o * 2 + 1] = end[e] } }
  }
  show(all) { this.o.visible = all || this.n > 0; if (this.n) for (const k of ['position', 'c', 'e']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true } this.g.setDrawRange(0, Math.max(1, this.n) * 6); this.n = 0 }
}
