// A pair of detailed hands for close pictures: fifteen finger joints each, a wrist that bends, posed every frame on the graphics card.
// Everything is worked out for a left hand (see hand.js: wrist at 0, fingers -y, thumb -z, palm +x). The right hand is the same one in the mirror, so its places are given with x turned round.
import * as THREE from 'three/webgpu'
import { MID } from './hand.js'
import { lerp } from './util.js'
const V = (x, y, z) => new THREE.Vector3(x, y, z), four = (a, ...d) => [0, 1, 2, 3].flatMap(i => a.map((x, k) => x + (d[i]?.[k] || 0)))
// per finger, index to little one: bend at the knuckle, middle, end, spread | thumb: across the palm, away, roll, two bends
export const BEND = {
  hook: [...four([1.18, 1.42, .72, 0], [-.10, -.05], [], [.05], [.10, .06]), .55, -.10, 0, .45, .55],
  open: [...four([.42, .62, .34, 0], [-.10], [], [.04], [.10]), .18, .12, 0, .10, .25],
  loose: [...four([.38, .52, .30, 0], [-.10, -.06], [], [.08, .06], [.16, .12]), .22, 0, 0, .15, .28],
  flat: [...four([-.02, .16, .12, 0], [.02, .03], [], [.03], [.05, .04]), .62, .30, 0, .12, .42],
  rim: [...four([.72, .70, .36, 0], [-.06], [], [.05], [.12, .05]), .42, .05, 0, .22, .30]
}
/** a hand somewhere: fingers along f, palm toward n, its own point `from` at `to` */
export function put(bend, f, n, from, to) {
  const F = V(...f).normalize(), X = V(...n), Y = F.clone().negate(); X.addScaledVector(Y, -X.dot(Y)).normalize()
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, V(0, 0, 0).crossVectors(X, Y))); return { q, p: V(0, 0, 0).copy(MID).sub(V(...from)).applyQuaternion(q).add(to), b: BEND[bend] }
}
export const between = (a, b, u) => u <= 0 ? a : u >= 1 ? b : { q: a.q.clone().slerp(b.q, u), p: a.p.clone().lerp(b.p, u), b: a.b.map((x, i) => lerp(x, b.b[i], u)) }
/** the hand goes along with a thing that turns by q about c */
export const along = (a, q, c) => ({ q: q.clone().multiply(a.q), p: a.p.clone().sub(c).applyQuaternion(q).add(c), b: a.b })
export const wristOf = a => V(0, 0, 0).sub(MID).applyQuaternion(a.q).add(a.p)

export class Hands {
  /** made: geometry, joints and rig from phone.js */
  constructor({ geo, h, rig }, mat) {
    this.root = new THREE.Group(); this.h = h; this.rig = rig; this.id = new THREE.Matrix4()
    this.pair = [1, -1].map(side => { const m = new THREE.SkinnedMesh(geo, mat), b = h.bones.map(() => { const o = new THREE.Bone(); o.matrixAutoUpdate = false; m.add(o); return o }); m.bind(new THREE.Skeleton(b, b.map(() => new THREE.Matrix4())), new THREE.Matrix4()); m.scale.x = side; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.root.add(m); return { m, b, side } })
  }
  /** i: 0 left, 1 right. elbow: where the forearm comes from. t keeps the fingers a little alive */
  set(i, a, elbow, t = 0) {
    const { b } = this.pair[i], M = {}, p = [0, 0, 0, 0, 0, 0, ...a.b]; for (let k = 6; k < 22; k++) p[k] += Math.sin(t * 2.3 + k * 1.7 + i * 2) * .018; this.rig(p, M)
    const W = new THREE.Matrix4().compose(a.p, a.q, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-MID.x, -MID.y, -MID.z)), up = V(...elbow).sub(wristOf(a)).normalize().applyQuaternion(a.q.clone().invert())
    M.arm = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), up)); this.h.bones.forEach((n, k) => b[k].matrix.multiplyMatrices(W, M[n] || this.id))
  }
}
