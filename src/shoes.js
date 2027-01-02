// The shoes: who wears which pair, how they hang on the legs, bend and get dirty. Made by tools/shoes/bake.mjs. Picked by Erwin, 2 Jan 2027: a pair of his own for every rival, and for you one that suits the place
import * as THREE from 'three/webgpu'
import { abs, cross, dFdx, dFdy, dot, float, length, max, min, mix, normalGeometry, normalMap, normalView, normalize, positionGeometry as pg, positionView, saturate, sign, sin, smoothstep, step, texture, uniform, uv, vec3 } from 'three/tsl'
import { smooth } from './util.js'
import { unpack } from './mesh.js'
import { noise3 } from './noise3.js'
import * as R from './road.js'

const RIVALS = ['gio', 'landy', 'xan', 'wrongway', 'ilya'], YOURS = { desert: 'runner', lake: 'trail', circuit: 'you', poland: 'canvas', russia: 'twoband', town: 'winter' }
/** the pair of a rival, or yours for the place you are in */
export const pairOf = who => RIVALS.includes(who) ? who : YOURS[R.PLACE.kind] || 'you'
/** what the ground here leaves on a shoe: dust on top, mud from below */
const DIRT = { desert: [1, 0], lake: [.45, .8], circuit: [.45, 0], poland: [.1, .5], russia: [.1, .1], town: [.35, .15] }, SAND = [.50, .355, .225], DUST = [.40, .335, .25]
/** where the toes bend, in the standing pose: right and left */
export const TOES = [[.104, .014, -.132], [-.104, .014, -.132]]

/** load: pictures, as in main.js. low: a phone. used: how dirty they are from the start */
export async function loadShoes(who, load, low = false, used = 0) {
  const id = pairOf(who), [H, d, n] = await Promise.all([unpack(`assets/${low ? 'low/' : ''}shoes/${id}.bin`), load(`assets/shoes/${id}_d.avif`, true), load(`assets/shoes/${id}_n.avif`)]), h = H.shoes, P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), U = new Float32Array(h.n * 2), I = new Uint16Array(h.n * 4), W = new Float32Array(h.n * 4), g = new THREE.BufferGeometry()
  for (let i = 0; i < h.n; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + h.q[i * 4 + c] / 65535 * h.sc[c]; N[i * 3 + c] = h.m[i * 4 + c] / 127 } for (let c = 0; c < 2; c++) U[i * 2 + c] = h.pat.q[i * 4 + c] / 65535
    /* shin, foot and toes (parts of rider.js, the toes come after the wrists) */ const r = P[i * 3] > 0, shin = smooth(.078, .135, P[i * 3 + 1]), toe = smooth(-.106, -.162, P[i * 3 + 2]) * (1 - shin); I.set([r ? 9 : 12, r ? 8 : 11, r ? 19 : 20, 0], i * 4); W.set([1 - shin - toe, shin, toe, 0], i * 4) }
  for (const [k, a, w] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['skinIndex', I, 4], ['skinWeight', W, 4]]) g.setAttribute(k, new THREE.BufferAttribute(a, w)); g.setIndex(new THREE.BufferAttribute(h.idx, 1)); d.anisotropy = n.anisotropy = 4
  return { id, geo: g, l: h.l, /** grime: what a fall leaves, toe: how far the toes are bent, right and left, in radians */ material({ grime, dusty, frost, toe }) {
    const [dry, mud] = DIRT[R.PLACE.kind] || DIRT.circuit, m = new THREE.MeshStandardNodeMaterial(), t = texture(n), y = pg.y, x = abs(pg.x).sub(.104), up = saturate(normalGeometry.y), a = noise3(pg.mul(38)).mul(.5).add(.5).toVar(), b = noise3(pg.mul(190)).mul(.5).add(.5).toVar(), k = max(dusty, used), C = l => vec3(...l)
    let c = texture(d).rgb, ro = t.b
    /* the skin folds where the foot bends, behind the toes */ const bend = mix(toe.y, toe.x, step(0, pg.x)), at = pg.z.add(.146).sub(x.mul(.20)).div(.056), on = smoothstep(-.15, .15, at).mul(smoothstep(1.25, .8, at)).mul(smoothstep(.030, .050, y)).mul(smoothstep(.13, .09, y)).mul(smoothstep(.25, .70, normalGeometry.y)).mul(saturate(bend.mul(2.2))), fold = abs(sin(at.mul(8).add(x.mul(30)).add(sin(x.mul(45)).mul(.4)))).mul(on).toVar()
    c = c.mul(float(1).sub(on.sub(fold).mul(.38)))
    if (dry) { const q = saturate(k.mul(up.mul(.8).add(.16)).add(smoothstep(.07, 0, y).mul(k).mul(.5))).mul(smoothstep(.10, .75, a.mul(.6).add(b.mul(.4)).add(k.mul(.2)))).mul(dry).toVar(); c = mix(c, C(R.DESERT ? SAND : DUST).mul(b.mul(.3).add(.85)), q.mul(.9)); ro = mix(ro, float(.97), q) }
    if (mud) { const q = k.mul(mud), line = q.mul(.085).sub(.002).add(a.sub(.5).mul(.05)).add(b.sub(.5).mul(.014)), s = max(smoothstep(.004, -.004, y.sub(line)), smoothstep(float(.80).sub(q.mul(.16)), float(.86).sub(q.mul(.16)), b.mul(.7).add(a.mul(.3))).mul(smoothstep(.16, .02, y.sub(line)))).mul(smoothstep(.04, .14, q)).toVar(), wet = smoothstep(.45, .65, a); c = mix(c, mix(vec3(.118, .078, .046), vec3(.058, .037, .022), wet).mul(b.mul(.5).add(.75)), s.mul(.95)); ro = mix(ro, mix(float(.95), float(.45), wet), s) }
    if (R.PLACE.snow || R.TOWN || R.WINTER) { const q = frost, line = q.mul(.050).add(.006).add(a.sub(.5).mul(.022)), wet = smoothstep(.006, -.006, y.sub(line)).mul(smoothstep(0, .15, q)), salt = smoothstep(.0045, 0, abs(y.sub(line).sub(.002))).mul(b.mul(.6).add(.4)).mul(q), w = smoothstep(float(.94).sub(q.mul(.55)), float(1.18).sub(q.mul(.55)), up.mul(.62).add(b.sub(.5).mul(.6)).add(a.sub(.5).mul(.55)).add(smoothstep(.03, 0, y).mul(.25))).mul(smoothstep(.02, .1, q)).toVar(); c = mix(mix(c, c.mul(.5), wet), vec3(.80), salt.mul(.55)); c = mix(c, vec3(.68, .73, .80).mul(b.mul(.25).add(.84)), w); ro = mix(mix(ro, ro.mul(.45), wet), float(.85), w) }
    m.colorNode = grime(c, float(0), pg.add(vec3(0, .7, 0))); m.roughnessNode = ro.max(.1); let N9 = normalMap(vec3(t.x, float(1).sub(t.y), 1))
    if (!low) { const h9 = fold.mul(.0042), dx = dFdx(positionView), dy = dFdy(positionView), r1 = cross(dy, normalView), r2 = cross(normalView, dx), det = dot(dx, r1), g9 = r1.mul(dFdx(h9)).add(r2.mul(dFdy(h9))).mul(sign(det)).div(abs(det).max(1e-9)).toVar(); N9 = normalize(N9.sub(g9.mul(min(1, float(1.2).div(length(g9).max(1e-4)))))) } m.normalNode = N9; return m } }
}
