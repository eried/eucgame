// The dark where a thing touches the ground: under cars and wheels, around hooves, posts and trunks, along the foot of every house. Flat patches that lie on the land and only take light away.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, cameraProjectionMatrix, exp, faceDirection, float, length, max, min, mix, modelViewMatrix, positionLocal, positionWorld, smoothstep, step, varying, vec2, vec3, vec4 } from 'three/tsl'

const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
/** one material for all. c: where in the patch, and half its core; e: how soft its edge, how dark */
export const contactMaterial = (banks = 0) => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 }), c = varying(attribute('c', 'vec4')), e = varying(attribute('e', 'vec2')), q = abs(c.xy).sub(c.zw), d = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)), k = smoothstep(e.x, e.x.mul(-.35), d)
  // a lamp on wheels does the opposite: e.y below 0 is how strong it is, c is metres to the side and ahead, half the way between two lamps, and how far it reaches. The picture under it is multiplied, so tarmac stays dark and snow shines
  const away = length(positionWorld.sub(cameraPosition)), dark = k.mul(k.add(.6).div(1.6)).mul(e.y.sub(step(2, e.y).mul(4)) /* 4 more: it belongs to something that moves */).mul(smoothstep(95, 60, away)), f = c.y.max(0), wide = f.mul(.17).add(.38), one = s => { const u = c.x.add(c.z.mul(s)).div(wide); return exp(u.mul(u).negate()) }
  const beam = one(-1).add(one(1)).mul(smoothstep(.2, 3.2, f)).mul(smoothstep(c.w, c.w.mul(.35), f)).mul(float(3.2).div(f.add(3.2))).mul(e.y).mul(smoothstep(170, 110, away)), lit = step(e.y, 0)
  // light has no edge where the ground swells through its flat patches: it is drawn as if it lay half a metre nearer to the eye, at the same place in the picture
  { const v = modelViewMatrix.mul(vec4(positionLocal, 1)).xyz; m.vertexNode = cameraProjectionMatrix.mul(vec4(v.mul(float(1).sub(step(attribute('e', 'vec2').y, 0).mul(min(float(.55).div(length(v).max(.5)), .22).add(smoothstep(3, 9, length(v)).mul(banks)) /* banks: and far enough to lie before a bank of snow, whose crest came through the light in dark patches */).add(step(2, attribute('e', 'vec2').y).mul(float(.12).div(length(v).max(1))) /* the dark under what moves, a hand nearer to the eye: uneven ground came through it under the wheel and cut it off along a ruled line */))), 1)) }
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
    for (let q = 0; q < 4; q++) { const a = (q === 1 || q === 2 ? 1 : -1) * W, b = (q > 1 ? 1 : -1) * L, px = x + a * k + b * s, pz = z + a * s - b * k, o = i * 4 + q, g = small ? g0 : this.ground(px, pz); this.p[o * 3] = px; this.p[o * 3 + 1] = (Math.abs(g - y) < .9 ? g : y) + .02; this.p[o * 3 + 2] = pz; this.c[o * 4] = a; this.c[o * 4 + 1] = b; this.c[o * 4 + 2] = hw; this.c[o * 4 + 3] = hl; this.e[o * 2] = soft; this.e[o * 2 + 1] = dark + 4 }
  }
  /** the light of a lamp on the ground ahead. y: the road there, h: which way, apart: half the way between two lamps, far: metres, strong: how many times brighter; lamps: what already shines on a place */
  beam(x, y, z, h, apart, far, strong, lamps, over = null /* how high snow lies there beside the street */, eye = null /* who looks */) {
    const s = Math.sin(h), k = Math.cos(h), at = [0, .14, .3, .5, .72, 1].map(q => q * far), W = f => (apart + f * .36 + .9), end = at.map(f => { const px = x + f * s, pz = z - f * k; return -strong / (1 + 9 * lamps(px, pz)) })
    /* where the ground falls away or stands up like a wall the light ends, it does not hang in the air */ let on = 1; const mid = at.map((f, j) => { const g = this.ground(x + f * s, z - f * k), b = j ? at[j - 1] : f, was = j ? this.ground(x + b * s, z - b * k) : y; if (Math.abs(g - was) > (f - b) * .34 + .3) on = 0; end[j] *= on; return g })
    /* three rows of corners: the middle and both sides. What lies behind a crest is lifted until the eye just sees it: else the far part of the light lay over the near one, a bright line across the snow */
    const high = [-1, 0, 1].map(side => { const row = at.map((f, e) => { let a = side * W(f), px = x + a * k + f * s, pz = z + a * s - f * k, low = side ? this.ground(px, pz) : mid[e], off = clamp(2 - Math.abs(low - mid[e]) / .6, 0, 1); if (side) for (const t of [.6, .36, .2]) { if (Math.abs(low - mid[e]) < .8) break; /* beside a bank it ends at the foot: climbing up it hung over the lane like a ramp, and its edge was a needle of light */ a = side * W(f) * t; px = x + a * k + f * s; pz = z + a * s - f * k; low = this.ground(px, pz); off = t > .5 ? .35 : 0 } let g = Math.max(low, mid[e] - .35) /* over the edge of a bank it goes straight on and fades: bent down, it dived under the crest and ended in hard steps */ + .03 + (over ? over(px, pz) : 0) + Math.min(.16, f * .016) /* a little above, or it dips into the kerb */
      return { a, px, pz, g, off, D: eye ? Math.hypot(px - eye.x, pz - eye.z) : 0 } })
      if (eye) { let D0 = 0, h0 = 0; for (const q of [...row].sort((a, b) => a.D - b.D)) /* from the eye outwards: a car that comes towards us throws its light the other way, and a needle of light lay across the lane */ { const g0 = q.g; if (D0 > .5 && q.D > D0) q.g = Math.max(q.g, Math.min(q.g + 1.6, eye.y - (eye.y - h0) * (q.D / D0) + .03 + (q.D - D0) * .07 /* between two corners it sags a little */)); q.off *= clamp(1.25 - (q.g - g0) / .45, 0, 1) /* what had to be lifted far lies in the dark behind the crest: lit, it hung in the air as a needle */; D0 = q.D; h0 = q.g } } return row })
    for (let j = 0; j < 10 && this.n < this.most; j++) { const i = this.n++, side = j % 2 ? 1 : -1, row = j >> 1; for (let q = 0; q < 4; q++) { const e = q > 1 ? row + 1 : row, f = at[e], out = (q === 1 || q === 2) === (side > 0), { a, px, pz, g, off } = high[out ? side + 1 : 1][e], o = i * 4 + q; this.p[o * 3] = px; this.p[o * 3 + 1] = g; this.p[o * 3 + 2] = pz; this.c[o * 4] = a; this.c[o * 4 + 1] = f; this.c[o * 4 + 2] = apart; this.c[o * 4 + 3] = far; this.e[o * 2] = 1; this.e[o * 2 + 1] = Math.min(-1e-4, end[e] * off) } }
  }
  show(all) { this.o.visible = all || this.n > 0; if (this.n) for (const k of ['position', 'c', 'e']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true } this.g.setDrawRange(0, Math.max(1, this.n) * 6); this.n = 0 }
}
