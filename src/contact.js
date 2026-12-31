// The dark where a thing touches the ground: under cars and wheels, around hooves, posts and trunks, along the foot of every house. Flat patches that lie on the land and only take light away.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, float, length, max, min, positionWorld, smoothstep, varying, vec2, vec3 } from 'three/tsl'

/** one material for all. c: where in the patch, and half its core; e: how soft its edge, how dark */
export const contactMaterial = () => {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -30 }), c = varying(attribute('c', 'vec4')), e = varying(attribute('e', 'vec2')), q = abs(c.xy).sub(c.zw), d = length(max(q, vec2(0))).add(min(max(q.x, q.y), 0)), k = smoothstep(e.x, e.x.mul(-.35), d)
  m.colorNode = vec3(0); m.opacityNode = k.mul(k.add(.6).div(1.6)).mul(e.y).mul(smoothstep(95, 60, length(positionWorld.sub(cameraPosition)))).mul(float(1)); m.side = THREE.DoubleSide
  m.blending = THREE.CustomBlending; m.blendSrc = THREE.ZeroFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor; return m      // the fourth number of the picture belongs to the blur and the wet road
}
/** lists of corners become something to draw */
export function contactGeometry(p, c, e) { const g = new THREE.BufferGeometry(), n = p.length / 12, ix = new Uint32Array(n * 6); for (let k = 0; k < n; k++) for (let i = 0; i < 6; i++) ix[k * 6 + i] = k * 4 + [0, 2, 1, 0, 3, 2][i]; g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('c', new THREE.BufferAttribute(c, 4)); g.setAttribute('e', new THREE.BufferAttribute(e, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g }

/** those that move, new every picture */
export class Contacts {
  constructor(scene, material, ground, most = 110) {
    this.ground = ground; this.most = most; this.n = 0; const g = this.g = contactGeometry(this.p = new Float32Array(most * 12), this.c = new Float32Array(most * 16), this.e = new Float32Array(most * 8)); for (const k of ['position', 'c', 'e']) g.attributes[k].setUsage(THREE.DynamicDrawUsage); g.setDrawRange(0, 6)
    const o = this.o = new THREE.Mesh(g, material); o.frustumCulled = false; o.matrixAutoUpdate = false; o.renderOrder = 1; o.name = 'contacts'; scene.add(o)
  }
  /** x, y, z: where it stands, h: which way it looks, hw, hl: half its width and length, soft: how far the dark reaches beyond, dark: 0 to 1 */
  put(x, y, z, h, hw, hl, soft, dark) {
    if (this.n >= this.most || dark < .02) return; const i = this.n++, s = Math.sin(h), k = Math.cos(h), W = hw + soft, L = hl + soft, small = W < .4 && L < .4, g0 = small ? this.ground(x, z) : 0
    for (let q = 0; q < 4; q++) { const a = (q === 1 || q === 2 ? 1 : -1) * W, b = (q > 1 ? 1 : -1) * L, px = x + a * k + b * s, pz = z + a * s - b * k, o = i * 4 + q, g = small ? g0 : this.ground(px, pz); this.p[o * 3] = px; this.p[o * 3 + 1] = (Math.abs(g - y) < .9 ? g : y) + .02; this.p[o * 3 + 2] = pz; this.c[o * 4] = a; this.c[o * 4 + 1] = b; this.c[o * 4 + 2] = hw; this.c[o * 4 + 3] = hl; this.e[o * 2] = soft; this.e[o * 2 + 1] = dark }
  }
  show(all) { this.o.visible = all || this.n > 0; if (this.n) for (const k of ['position', 'c', 'e']) { const a = this.g.attributes[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true } this.g.setDrawRange(0, Math.max(1, this.n) * 6); this.n = 0 }
}
