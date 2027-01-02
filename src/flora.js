// Trees, bushes, grass, rocks, guard rails, posts.
import * as THREE from 'three/webgpu'
import { Fn, atan, normalGeometry, cross, dFdx, dFdy, float, vec2, vec3, vec4, attribute, texture, positionLocal, positionWorld, normalLocal, normalView, normalWorld, cameraViewMatrix, cameraPosition, positionViewDirection, normalize, dot, pow, max, min, mix, smoothstep, saturate, sin, cos, time, varying, length, uv, uniform, instanceIndex, diffuseColor, modelWorldMatrix, mat3, hash, fract, fwidth, interleavedGradientNoise, referenceAttribute, cameraProjectionMatrix, screenSize, positionGeometry, abs, step as stepAt, mx_noise_float } from 'three/tsl'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as R from './road.js'
import { VERGE } from './terrain.js'
import { rng, clamp, lerp, smooth, noise, tries, get } from './util.js'
import { contactMaterial, contactGeometry, Contacts } from './contact.js'
import { STATIC, NEAR, sunDir } from './sky.js'
import { LeafMaterial, SUNNY, cutOut, EDGE } from './leaf.js'
export { LeafMaterial }
import { makeRoadside, wireAt } from './roadside.js'
import { TROD } from './kvartal.js'
import { makeSetting, taken, before, paved, tyred, plan, AVENUE } from './setting.js'
import { fenced, nearPipe } from './kvartal.js'
import { setback, onWay, front, slabbed } from './city.js'
import { onSquare } from './oldtown.js'
import { KINDS, spruce } from './trees.js'
import { bareTree, bareBark } from './bare.js'
import { woodFloor } from './woodfloor.js'

/** sky light for leaves and grass: blue from above, warm bounce from below */
export const hemi = n => mix(vec3(.30, .24, .16), vec3(.50, .62, .80), n.y.mul(.5).add(.5)).mul(.47)

const gl = new GLTFLoader()
const mesh = (g, n) => { const m = g.scene.getObjectByName(n); return m && m.geometry }

/** scatter -> instanced meshes in square cells, so whole cells can be culled */
function cells(scene, items, size, parts, { cast = true, still = true, reach = 1e9, order = 0 } = {}) {
  const by = new Map(), M = new THREE.Matrix4(), out = []
  for (const it of items) { const k = Math.floor(it.x / size) + ',' + Math.floor(it.z / size); (by.get(k) || by.set(k, []).get(k)).push(it) }
  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3()
  for (const list of by.values()) for (const p of parts) {
    const im = new THREE.InstancedMesh(p.geo, p.mat, list.length)
    list.forEach((it, i) => { M.compose(v.set(it.x, it.y, it.z), q.setFromEuler(e.set(it.rx || 0, it.r, it.rz || 0, 'YXZ')), s.set(it.s, it.s * (it.sy || 1), it.s)); im.setMatrixAt(i, M); if (it.kind) { it.im = im; it.i = i } })
    im.castShadow = cast; im.receiveShadow = im.static = true; im.matrixAutoUpdate = false; im.computeBoundingSphere(); list.forEach((it, i) => { if (it.dim) im.instanceMatrix.array[i * 16 + 3] = it.dim })      // the fourth row of the matrix is free: how far the slope it grows on is turned away from the sun
    if (still) im.layers.enable(STATIC)
    if (order) im.renderOrder = order; im.userData.reach = p.reach || reach; im.userData.from = p.from || 0; scene.add(im); out.push(im)
  }
  return out
}

/** trees: one list per plant part, refilled with what the picture and the small shadow map really see. parts: [{ geo, mat, from, to }], shade: [[geo, mat]] */
export function herd(scene, items, parts, shade, small, order = 0) {
  const n = items.length, A = new Float32Array(n * 16), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3(), g0 = parts[0].geo; g0.computeBoundingSphere(); const cy = g0.boundingSphere.center.y, R0 = Math.max(g0.boundingSphere.radius, cy)
  items.forEach((it, i) => M.compose(v.set(it.x, it.y, it.z), q.setFromEuler(e.set(it.rx || 0, it.r, it.rz || 0, 'YXZ')), s.set(it.s * (it.w || 1), it.s * (it.sy || 1), it.s * (it.w || 1))).toArray(A, i * 16)); items.forEach((it, i) => { if (it.dim) A[i * 16 + 3] = it.dim }); const most = parts.at(-1).to * (1 + (parts.at(-1).soft || 0))
  const mk = (geo, mat, layer) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = im.matrixAutoUpdate = false; im.receiveShadow = !layer; im.castShadow = !!layer; im.layers.set(layer); im.userData.own = true; if (order) im.renderOrder = order; scene.add(im); return im }
  const L = parts.map(p => mk(p.geo, p.mat, 0)), N = small ? shade.map(([g, m]) => mk(g, m, NEAR)) : [], B = shade.map(([near, m, g = near]) => { const im = mk(g, m, STATIC); im.instanceMatrix.array.set(A); im.count = n; return im }), at = new Int32Array(L.length)
  const copy = (im, i, k, fade = 0) => { const O = im.instanceMatrix.array; for (let j = 0, a = i * 16, b = k * 16; j < 16; j++) O[b + j] = A[a + j]; O[k * 16 + 7] = fade }, sent = (im, k) => { im.count = k; im.visible = k > 0; if (k) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, k * 16); im.instanceMatrix.needsUpdate = true } }
  return { L, N, B, fill(eye, planes, box, scale, least = 0) {
    at.fill(0); let sh = 0
    for (let i = 0, a = 0; i < n; i++, a += 16) {
      const k = A[a + 5], r = R0 * k, x = A[a + 12], y = A[a + 13] + cy * k, z = A[a + 14], dx = x - eye.x, dz = z - eye.z, d = Math.sqrt(dx * dx + dz * dz); if (d > most * scale) continue; let on = true
      for (let p = 0; p < 4; p++) { const f = planes[p]; if (f.normal.x * x + f.normal.y * y + f.normal.z * z + f.constant < -r - 3 - d * .04) { on = false; break } }
      if (on) for (let p = 0; p < L.length; p++) { const o = parts[p]; const f = (o.from || 0) * scale, t = o.to * scale, w = o.soft || 0; if (d < f * (1 - w) || d >= t * (1 + w)) continue; /* soft: the share of the way over which it comes and goes. 0 to 1 coming, 0 to -1 going, 0 all there */ const come = f && w ? (d - f * (1 - w)) / (2 * w * f) : 1, go = w && t < 1e8 ? (d - t * (1 - w)) / (2 * w * t) : 0; copy(L[p], i, at[p]++, come < 1 ? Math.max(come, .002) : go > 0 ? -Math.min(go, .998) : 0) }
      if (small && d < 170) { const { t, right: u, up: w, sun: c, HW, HH } = box, X = x - t.x, Y = y - t.y, Z = z - t.z; if (Math.abs(X * u.x + Y * u.y + Z * u.z) < HW + 1 + r && Math.abs(X * w.x + Y * w.y + Z * w.z) < HH + 1 + r && Math.abs(X * c.x + Y * c.y + Z * c.z) < 70 + r) { for (const m of N) copy(m, i, sh); sh++ } }
    }
    L.forEach((m, p) => sent(m, Math.max(at[p], least))); N.forEach(m => sent(m, Math.max(sh, least)))
  } }
}

export async function makeFlora(scene, T, load, { grass = 1, trees = 1, reach = 1, small = true, ground } = {}) {
  const tex = async (u, s) => { const t = await load(u, s); t.flipY = false; t.anisotropy = 4; return t }
  // trees and bushes are grown here (trees.js); they share one picture of twigs and two kinds of bark
  const pics = Promise.all([tex('assets/plants/twigs_d.avif', true), tex('assets/plants/spruce_n.avif'), tex('assets/plants/oak_n.avif')]), shape = g => { const q = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', g.P, 3], ['normal', g.N, 3], ['uv', g.U, 2], ['color', g.C, 3]]) if (a.length) q.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); q.setIndex(g.I); return q }
  const [twigs, firN, oakN] = await pics; for (const t of [firN, oakN]) t.wrapS = t.wrapT = THREE.RepeatWrapping; const P = k => { const near = KINDS[k](true), far = KINDS[k](false), fir = k[0] === 'f', mid = k[0] !== 'b' && KINDS[k]('mid'); return { cards1: mid && shape(mid.cards), trunk1: mid && shape(mid.trunk), cards: shape(near.cards), trunk: shape(near.trunk), cards2: shape(far.cards), trunk2: far.trunk && shape(far.trunk), d: twigs, bn: fir ? firN : oakN, wide: fir ? .62 : .70 } }
  const [firA, firB, oakA, oakB, bushA, bushB, bushC] = ['firA', 'firB', 'oakA', 'oakB', 'bushA', 'bushB', 'bushC'].map(P), MIDS = { firA, firB, oakA, oakB }
  const rocks = await Promise.all(['rock_a', 'rock_b', 'rock_c'].map(async id => { const [g, d, n] = await Promise.all([tries(() => gl.loadAsync(`assets/plants/${id}.glb`)), tex(`assets/plants/${id}_d.avif`, true), tex(`assets/plants/${id}_n.avif`)]); return { geo: mesh(g, 'rock'), d, n } }))

  const rot = q => cameraViewMatrix.transformDirection(q)
  const leafMat = (p, tint, through, sway, cut = .42, deepest = .42) => {
    // baked pictures are stored bottom-up in card space
    const m = new LeafMaterial({ side: THREE.DoubleSide }, through), at = attribute('color', 'vec3'), t = texture(p.d, vec2(uv().x, uv().y.oneMinus())).bias(p.cards2 ? -1.2 : -.8)      // sharper than usual: the gaps between the leaves must not close further away
    const all16 = referenceAttribute('instanceMatrix', 'mat4'), spot = all16.element(3), fade9 = all16.element(1).w, deep = varying(at.x), rnd = varying(hash(spot.x.add(3000).mul(16).floor().add(spot.z.add(3000).mul(16).floor().mul(7919))))
    const leaf9 = p.wide < .65 ? vec3(t.r.min(t.g.mul(1.22)), t.g, t.b) /* the wood of the twigs was as red as paint in the sun */ : t.rgb; m.colorNode = vec4(leaf9.mul(tint).mul(mix(deepest, 1.12, deep)).mul(mix(vec3(.82, .86, .8), vec3(1.2, 1.1, .92), rnd)), 1)
    /* far off the picture of a twig is a grey haze: without a lower limit there the needles vanish and bare poles are left */ const away = length(positionWorld.sub(cameraPosition)), limit0 = p.whole ? float(cut) /* a picture of a whole tree: with less it was a paddle */ : mix(float(cut), float(cut * .42), smoothstep(35, 190, away))
    /* a card seen from its edge is a straight line across the trunk behind it: it thins out to nothing before that */ const limit = p.cards2 ? limit0.add(smoothstep(.44, .11, dot(normalize(cross(dFdx(positionWorld), dFdy(positionWorld))), normalize(cameraPosition.sub(positionWorld))).abs()).mul(smoothstep(44, 22, away)) /* further off trees have fewer boughs round a dark inside, which must stay covered */.mul(.6)) : limit0
    m.opacityNode = saturate(t.a.sub(limit).div(max(fwidth(t.a), .06)).add(.5)).mul(smoothstep(1.3, 2.3, length(positionWorld.sub(cameraPosition)))); cutOut(m, .02)
    m.maskShadowNode = texture(p.d, vec2(uv().x, uv().y.oneMinus())).a.greaterThan(interleavedGradientNoise(uv().mul(2048).floor()).mul(.7).add(.15))   // the shadow pass does not read opacityNode; without this every card casts a full rectangle
    const low9 = p === bushA || p === bushB || p === bushC, soft = low9 ? normalize(varying(normalLocal).add(vec3(0, .55, 0))) /* light comes back from the ground: the leaves at the foot of a bush were black flakes */ : normalize(varying(normalLocal)), nm = p.n && !EDGE.one && texture(p.n, vec2(uv().x, uv().y.oneMinus())).xyz.mul(2).sub(1)                 // crown direction, turned by the instance matrix
    m.normalNode = rot(nm ? normalize(mix(soft, nm, .35)) : soft); m.corner = m.normalNode
    if (R.PLACE.snow) { const c = m.colorNode.rgb, lie = smoothstep(.60, .84, texture(T.noise, positionWorld.xz.add(positionWorld.y.mul(.7)).mul(.23)).g.mul(.55).add(soft.y.mul(.38)).add(deep.mul(.22))); m.colorNode = vec4(mix(mix(vec3(dot(c, vec3(.3, .5, .2))), c, .45).mul(.8), vec3(.66, .70, .76), lie.mul(.85)), 1) }     // snow lies on the boughs, and the needles are dull with frost
    if (EDGE.one && !R.PLACE.snow) { m.colorNode = vec4(leaf9.mul(varying(tint.mul(mix(deepest, 1.12, at.x)).mul(mix(vec3(.82, .86, .8), vec3(1.2, 1.1, .92), rnd)))), 1); m.emissiveNode = leaf9.mul(varying(tint.mul(mix(deepest, 1.12, at.x)).mul(mix(vec3(.82, .86, .8), vec3(1.2, 1.1, .92), rnd)).mul(hemi(soft)).mul(mix(.85, 1.15, at.x)))) } else m.emissiveNode = m.colorNode.rgb.mul(hemi(soft)).mul(mix(.85, 1.15, deep))
    const w = sin(time.mul(1.7).add(positionWorld.x.mul(.21)).add(at.z.mul(6.28))).mul(sway).mul(at.y).mul(at.x.add(.2))
    /* one version of a tree takes over from the other bough by bough: every card has a number that is the same in both, and it is there in one of them only (herd writes how far along: above 0 coming, below 0 going) */ const here = mix(float(1).sub(stepAt(fade9, at.z)), stepAt(fade9.negate(), at.z), stepAt(fade9, 0)).max(stepAt(fade9.abs(), .0001))
    m.positionNode = mix(spot.xyz, positionLocal.add(vec3(w, w.mul(.3), w.mul(.6))), here)
    if (p.cards2) m.receivedShadowPositionNode = positionWorld.add(sunDir.mul(.7))                                          // light gets a little way into a crown
    return m
  }
  // bark, laid round every trunk from the sides and from above. The relief also gives the colour: dark in the cracks, pale on the plates, a little green low down on the shady side
  const barkMat = (p, tint, round9 = false, stands = false) => { const m = new THREE.MeshStandardNodeMaterial({ roughness: .95 }), n0 = varying(normalLocal), W0 = n0.abs().pow(4), W = W0.div(W0.x.add(W0.y).add(W0.z).max(1e-4)), q = positionWorld.mul(1 / p.wide), bx = texture(p.bn, q.zy.add(vec2(0, .43)) /* two sides at the same height mirrored each other: faces looked out of the trunk */), by = texture(p.bn, q.xz), bz = texture(p.bn, q.xy), wrap9 = round9 && (() => { /* a straight trunk: the picture goes round it twice, and climbs a little as it goes. Two looks instead of four, and no side is the mirror of another */ const a = varying(normalGeometry.xz), h = varying(positionGeometry.y).mul(1 / .88), o = varying(hash(instanceIndex.add(17))), u = atan(a.x, a.y).div(Math.PI), at = (k, e, s) => { const c = u.mul(k).add(h.mul(s)).add(o), v = h.mul(e).add(o.mul(7)), g = d => { const x = d(u), y = d(fract(u.mul(.5).add(.5)).mul(2)); return vec2(mix(y, x, stepAt(x.abs(), y.abs())).mul(k).add(d(h).mul(s)), d(h).mul(e)) }; return texture(p.bn, vec2(c, v)).grad(g(dFdx), g(dFdy)) }; return { t: at(2, 1.5, .05).toVar(), fine: at(5, 3.1, .07), long9: at(3, .36, .02) } /* plates two fingers wide whose furrows run up the trunk: as wide as a hand and leaning they were camouflage */ })(), t = round9 ? wrap9.t.xyz : bx.xyz.mul(W.x).add(by.xyz.mul(W.y)).add(bz.xyz.mul(W.z)), nx = bx.xy.mul(2).sub(1), nz = bz.xy.mul(2).sub(1), up = stands ? varying(positionGeometry.y) /* of the tree itself: the other one is counted from the sea, and no trunk ever had its moss */ : positionLocal.y, big = texture(T.noise, vec2(q.x.add(q.z), q.y.mul(.4)).mul(.13))
    m.normalNode = rot(round9 ? (() => { const n = normalize(n0), e = t.xy.mul(2).sub(1); return normalize(n.add(vec3(n.z, 0, n.x.negate()).mul(e.x.mul(.85))).add(vec3(0, e.y.mul(.45), 0))) })() : normalize(normalize(n0).add(vec3(0, nx.y.mul(.55), nx.x.mul(.85)).mul(W.x)).add(vec3(nz.x.mul(.85), nz.y.mul(.55), 0).mul(W.z)) /* furrows run up the trunk: with ledges as strong as they it looked like creased leather */))
    const q2 = vec2(mix(q.x, q.z, stepAt(n0.z.abs(), n0.x.abs())), q.y.mul(.62)).mul(2.9), fine9 = round9 ? wrap9.fine : texture(p.bn, q2)
    m.colorNode = mix(mix(tint.mul(.46), tint.mul(1.04), smoothstep(.10, .78, t.z)) /* black cracks beside pale plates were camouflage from ten metres away */.mul(fine9.z.mul(.44).add(.78)).add(smoothstep(.62, .86, t.z).mul(big.b).mul(.045)).mul(big.r.mul(.44).add(.78)).mul(round9 ? mix(float(.50), float(1.22), smoothstep(.24, .66, wrap9.long9.z)) /* long furrows up the trunk: from ten metres away it was a pillar of concrete */ : float(1)), vec3(.075, .095, .035).mul(t.z.add(.4)), smoothstep(.52, .70, big.g).mul(smoothstep(2.6, .2, up)).mul(.7)); m.colorNode = mix(m.colorNode, mix(vec3(.150, .112, .058), vec3(.092, .112, .036), smoothstep(.40, .60, fine9.z.mul(.5).add(big.b.mul(.5)))).mul(t.z.mul(.7).add(.5)), smoothstep(.92, .40, up.add(big.r.sub(.5).mul(.9)).add(t.z.sub(.5).mul(.34)).add(fine9.z.sub(.5).mul(.22))).mul(.88)) /* earth, needles and moss climb the foot in tongues: it stood on the ground like a cut post */; if (round9) { p.trunk.computeBoundingBox(); const tall = p.trunk.boundingBox.max.y; m.colorNode = mix(m.colorNode, mix(vec3(.014, .018, .008), vec3(.036, .034, .018), t.z), varying(smoothstep(.17, .30, positionGeometry.y.div(tall))).mul(.95) /* from the first boughs on */) } /* up in the crown it is thin, dark and half green: from above a pale pole stood in every fir */ const core = varying(stepAt(1.5, uv().x)); m.colorNode = mix(m.colorNode, vec3(.016, .026, .010).mul(big.b.add(.5)), core); m.emissiveNode = m.colorNode.mul(hemi(normalize(varying(normalLocal)))).mul(t.z.mul(.6).add(.45)); return m }
  const kind = (p, tint, through, sway, bark, cut = .45) => { const mat = leafMat(p, tint, through, sway, cut, .58), wood = barkMat(p, bark, p.wide < .65, true); return [{ geo: p.cards, mat, reach: 38 }, { geo: p.trunk, mat: wood, reach: 38 }, { geo: p.cards2, mat, from: 38 }, ...(p.trunk2 ? [{ geo: p.trunk2, mat: wood, from: 38 }] : [])] }
  const fir = vec3(1.30, 1.22, .95), oak = R.WINTER ? vec3(.62, .40, .22) : vec3(.84, .96, .80)
  const sage = vec3(...(R.DESERT ? [1.34, 1.02, 1.45] : [1, 1, 1]))      // dry country: grey-green scrub
  const K = {
    firA: kind(firA, fir, vec3(.62, .82, .30), .05, vec3(.155, .116, .088), .5), firB: kind(firB, fir, vec3(.62, .82, .30), .05, vec3(.155, .116, .088), .5),
    oakA: kind(oakA, oak, vec3(.98, 1.12, .44), .05, vec3(.088, .074, .058), R.WINTER ? .93 : .45), oakB: kind(oakB, oak, vec3(.98, 1.12, .44), .05, vec3(.088, .074, .058), R.WINTER ? .93 : .45),      // in winter a few brown leaves are left
    /* in the low sun a leaf is a paler green, not lemon yellow: half a bush in the sun and half in the shade looked like two plants */ bushA: kind(bushA, vec3(...(R.DESERT ? [1.05, .96, .62] : [.90, .98, .66])).mul(sage), vec3(...(R.DESERT ? [.72, .80, .40] : [.55, .80, .36])), .03, vec3(.17, .148, .120)), bushB: kind(bushB, vec3(...(R.DESERT ? [1.18, .98, .62] : [.98, .98, .66])).mul(sage), vec3(...(R.DESERT ? [.76, .80, .42] : [.60, .80, .38])), .03, vec3(.17, .148, .120)), bushC: kind(bushC, vec3(...(R.DESERT ? [1.15, 1.10, .85] : [.98, 1.06, .80])).mul(sage), vec3(...(R.DESERT ? [.78, .84, .50] : [.60, .82, .42])), .02, vec3(.17, .148, .120))
  }

  /** how far the ground at x, z is turned away from the sun: 0 lit, 1 dark. What grows there is dark too; it stood in full light on the shady side of a hill and seemed to glow */
  const dim = (x, z, full = .17) => { const e = 1.2, S = sunDir.value, gx = (R.height(x + e, z) - R.height(x - e, z)) / (2 * e), gz = (R.height(x, z + e) - R.height(x, z - e)) / (2 * e); return +smooth(full, full > .1 ? full * .55 : .02, (S.y - gx * S.x - gz * S.z) / Math.hypot(gx, 1, gz)).toFixed(3) }, shady = m => { const far = varying(referenceAttribute('instanceMatrix', 'mat4').element(0).w); m.receivedShadowNode = Fn(([s]) => s.mul(far.oneMinus())); return m }
  if (!R.CITY && !R.PLACE.snow) for (const k of ['bushA', 'bushB', 'bushC']) { shady(K[k][0].mat); shady(K[k][1].mat) }

  // ---- where things grow
  const r = rng(11), L = { firA: [], firB: [], oakA: [], oakB: [], bushA: [], bushB: [], bushC: [], r0: [], r1: [], r2: [] }
  const solid = []                                              // things you can hit: {x,z,r,kind}
  const lone = new Map(), alone = (x, z, s) => { const i = Math.floor(x / 3), j = Math.floor(z / 3); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const q of lone.get((i + a) * 9973 + j + b) || []) if (Math.hypot(q[0] - x, q[1] - z) < (q[2] + s) * .85) return false; const k = i * 9973 + j; lone.has(k) || lone.set(k, []); lone.get(k).push([x, z, s]); return true }      // stones that were pushed into each other looked like beads on a string
  const put = (k, x, z, s, o = {}) => { if (k[0] === 'r' && !alone(x, z, s) || k[0] === 'b' && (tyred(x, z) || R.CITY && front(plan, x, z))) return null; const it = { x, z, y: (o.y ?? R.height(x, z)) - (o.sink || 0), r: o.r ?? r() * 6.283, s, low: o.sink || 0, ...(k[0] === 'b' ? { dim: dim(x, z) } : {}), ...o.extra }; L[k].push(it); return it }
  const slope = (x, z) => { const e = 2, a = R.height(x + e, z) - R.height(x - e, z), b = R.height(x, z + e) - R.height(x, z - e); return Math.hypot(a, b) / (2 * e) }
  /** a bush stands square to its slope, or one half of it hangs in the air: how far it leans, for its turn a */
  const lean = (x, z, a) => { const e = .7, gx = (R.height(x + e, z) - R.height(x - e, z)) / (2 * e), gz = (R.height(x, z + e) - R.height(x, z - e)) / (2 * e), c = Math.cos(a), s = Math.sin(a), nx = -gx * c + gz * s, nz = -gx * s - gz * c; return { r: a, extra: { rx: clamp(Math.atan(nz), -.5, .5), rz: clamp(-Math.atan(nx), -.5, .5) } } }
  /** height of what is really drawn here: beside the road the verge, further out the land's coarser triangles */
  const crest9 = (x, z, p) => { if (!R.DESERT) return false; const h = d => R.height(x - p.f.tz * d, z + p.f.tx * d), e = Math.abs(p.lat) - p.f.half; return R.height(x, z, p) - (h(2) + h(-2)) / 2 > .2 || e > 14.4 && e < 17.2 && Math.abs(h(1) - h(-1)) > .8 /* where the strip beside the road ends on a slope */ }      // on a sharp crest the land is drawn lower than it is: grass hung in the air there
  const drawn = (x, z, p) => { const e = Math.abs(p.lat) - p.f.half; if (e >= 14.9) return ground(x, z)?.y ?? R.height(x, z, p); if (e < 6.2 || !p.lat) return R.height(x, z, p)
    const k = VERGE.findIndex(v => v > e), a = VERGE[k - 1], b = VERGE[k], cx = x - p.f.x, cz = z - p.f.z, at = v => { const q = (p.f.half + v) / Math.abs(p.lat); return R.height(p.f.x + cx * q, p.f.z + cz * q) }; return at(a) + (at(b) - at(a)) * (e - a) / (b - a) }
  // a tree stands on its whole foot: the lowest ground under the flare of its roots counts, so no root hangs in the air on a slope
  const TREE = { firA, firB, oakA, oakB }, foot = Object.fromEntries(Object.entries(TREE).map(([k, t]) => { const g = t.trunk.attributes.position, v = new THREE.Vector3(); let low = 1e9, w = 0; for (let i = 0; i < g.count; i++) low = Math.min(low, g.getY(i)); for (let i = 0; i < g.count; i++) { v.fromBufferAttribute(g, i); if (v.y < low + .12) w = Math.max(w, Math.hypot(v.x, v.z)) } return [k, w] }))
  const FEET = []      // round the trunks beside the way grow tufts: bark met moss along a clean cut
  const near2 = new Map(), cell = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4), clear = (x, z, m) => { const a = Math.floor(x / 4), b = Math.floor(z / 4); for (let i = -3; i < 4; i++) for (let j = -3; j < 4; j++) for (const t of near2.get((a + i) + ',' + (b + j)) || []) if (Math.hypot(t[0] - x, t[1] - z) < Math.max(m, t[2])) return false; return true }
  const FLOOD = []; if (R.PLACE.paint === 'race') for (let s = 90; s < R.N; s += 430) for (const l of [R.HALF + 20, -R.HALF - 20]) { const f = R.frame(s, {}); FLOOD.push([f.x - f.tz * l, f.z + f.tx * l]) }      // the flood lights of setting.js: one grew out of the top of a fir
  const plant = (k, x, z, s, p, gap = 1.6) => { const w = foot[k] * s * .7, crown = (k[0] === 'f' ? 3.3 : 1.9) * s; if (!clear(x, z, gap) || (R.DESERT && Math.abs(p.lat) < 60 && wireAt(x, z) < crown + 3.2) || FLOOD.some(([a, b]) => Math.hypot(a - x, b - z) < crown + 1.5) || (R.PLACE.kind === 'russia' && ((p.lat > 8.4 - crown && p.lat < 11 + crown) || nearPipe(p, crown + .6) || fenced(p, 1.3)))) return null;      /* the strip under the power line is kept free */ let lo = drawn(x, z, p), hi = lo; for (let i = 0; i < 6; i++) { const X = x + Math.cos(i * 1.047) * w, Z = z + Math.sin(i * 1.047) * w, y = drawn(X, Z, R.project(X, Z, p.s)); lo = Math.min(lo, y); hi = Math.max(hi, y) }
    if (hi - lo > .45 + w * .8) return null; near2.set(cell(x, z), [...near2.get(cell(x, z)) || [], [x, z, gap]]); if (k[0] === 'f' && Math.abs(p.lat) - p.f.half < (small ? 4 : 9)) FEET.push([x, z, foot[k] * s, p.s, (k === 'firA' ? .40 : .31) * s]); const b = noise(x * .37 + 5, z * .37 + 60), c = noise(x * .29 + 80, z * .29 + 3), fir = k[0] === 'f'; return put(k, x, z, s, { extra: { ...(fir ? { sy: .82 + noise(x * .83 + 11, z * .83 + 47) * .42 } /* slim ones and squat ones: two shapes stood there by the hundred */ : R.PLACE.green ? { sy: (k === 'oakA' ? 1.18 : 1.02) + c * .42 } : {}) /* in green country they grow up rather than out: low wide crowns on forked stems belong in a savannah */, w: 1 + (b - (fir ? .38 : .5)) * (fir ? .62 : .4), rx: (c - .5) * (fir ? .05 : .12), rz: (b - .5) * (fir ? .05 : .12) }, y: lo, sink: (k[0] === 'f' ? .06 + .30 * s : .10 * s) + (hi - lo) * .35 }) }
  const RACE = R.PLACE.paint === 'race'                       // nothing grows between the track and its tyre walls, or before a stand
  // forest and groves: near the road every tree, further out whole groves instead of single trees far apart; pines keep to the forest, oaks stand in the grass
  const step = 7.2 / Math.sqrt(trees)
  for (let x = -1100; x < 1100; x += step) for (let z = -1000; z < 1000; z += step) {
    const px = x + (r() - .5) * step * .95, pz = z + (r() - .5) * step * .95, roll = r()
    const f = R.forest(px, pz), grove = smooth(.60, .74, noise(px * .013 + 8, pz * .013 + 44)), want = f * .8 + (1 - f) * grove * .075 + .0008; if (roll > want) continue
    const p = R.project(px, pz), d = Math.abs(p.lat) - p.f.half, t = d > 420 ? .74 : d > 150 ? .63 : 0; if (d < 4.6 || (f > .3 && t && roll > want * smooth(t - .06, t + .06, noise(px * .021 + 70, pz * .021 + 12)))) continue
    if (taken(px, pz, RACE ? 17 : 5) || paved(px, pz) || (R.CITY && (d < 42 || onWay(plan, px, pz))) /* along the street stand the trees of the street: a wild fir grew on the way to the shops */ || (RACE && (d < 15 || before(px, pz)))) continue; const y = drawn(px, pz, p); if (y < R.WATER + .8) continue
    const st = slope(px, pz); if (st > .62) continue
    const pine = r() < (f > .3 ? .86 : .05); if (!pine && st > .40) continue /* no broad crown grows out of a wall of rock */
    if (pine) { const s = .62 + r() * .5; if (plant(r() < .55 ? 'firA' : 'firB', px, pz, s, p) && d < 40) solid.push({ x: px, z: pz, r: .3 * s, kind: 'tree' }) }
    else { const a = r() < .5, s = a ? 1.7 + r() * 1.3 : 1.4 + r() * .9; if (plant(a ? 'oakA' : 'oakB', px, pz, s, p, 12) /* a fir six metres behind grew out of the round crown */ && d < 40) solid.push({ x: px, z: pz, r: a ? .32 : .25, kind: 'tree' }) }
  }
  // an old avenue: a tree every few metres on both sides
  for (const [a, b] of AVENUE) for (let s = a; s < b; s += 13) for (const side of [-1, 1]) { const q = R.frame(s + r() * 1.5, {}), l = side * (R.HALF + 3.6 + r() * .5), x = q.x - q.tz * l, z = q.z + q.tx * l; if (r() < .1 || taken(x, z, 3) || !clear(x, z, 9.5) || Math.abs(q.curv) > .006) continue; near2.set(cell(x, z), [...near2.get(cell(x, z)) || [], [x, z, 8]]); const s2 = 1.5 + r() * .8; put(r() < .5 ? 'oakA' : 'oakB', x, z, s2, { sink: .2 }); solid.push({ x, z, r: .3, kind: 'tree' }) }
  // the wide streets of the city: a row of trees on the lawn; on the pavement each stands in a square of earth with a stone rim
  const beds = []
  if (R.CITY) for (let s = 6; s < R.N; s += 11) for (const side of [-1, 1]) { const b = setback(s, side); if (b < 6) continue; const q = R.frame(s + r() * 2, {}), l = side * (R.HALF + (b > 12 ? 11.5 : 7.2) + r() * .6), x = q.x - q.tz * l, z = q.z + q.tx * l; if (r() < .12 || taken(x, z, 2.2) || onWay(plan, x, z) || Math.abs(R.project(x, z).lat) < R.HALF + 6.4) continue; if (plant(r() < .5 ? 'oakA' : 'oakB', x, z, 1.1 + r() * .7, R.project(x, z), 3)) { solid.push({ x, z, r: .25, kind: 'tree' }); if (paved(x, z)) beds.push({ x, z, y: R.height(x, z), r: Math.atan2(-q.tx, -q.tz), s: 1 }) } }
  // behind the houses of the Old Town lies a park: between them one looked over an empty meadow
  if (R.PLACE.square) for (let s = 3430; s < 4150; s += 1.7) for (const side of [-1, 1]) { const q = R.frame(s, {}), l = side * (R.HALF + 15 + r() * 95), x = q.x - q.tz * l, z = q.z + q.tx * l, p = R.project(x, z); if (Math.abs(p.lat) < R.HALF + 12 || onSquare(x, z, 2) || taken(x, z, 4.5) || paved(x, z) || slabbed(plan, x, z) || onWay(plan, x, z)) continue; if (plant(r() < .5 ? 'oakA' : 'oakB', x, z, 1.5 + r() * 1.1, p, 7)) solid.push({ x, z, r: .28, kind: 'tree' }) }
  // a path through the woods: trunks close on both sides, thinner further in. They are solid. Pines, because oaks reach out over the path at head height
  const race9 = R.PLACE.kind === 'circuit'      // a dirt track for races lies open: the stands looked into a wall of trunks
  if (R.PLACE.wide) for (let s = 0; s < R.N; s += .72 / trees) for (const side of [-1, 1]) {
    const q = R.frame(s + r(), {}), e = race9 ? 24 + r() * 34 : 1.05 + r() ** 1.6 * 13, u = r(); if (q.path < .6 || u > (race9 ? .12 : .8)) continue; const l = side * (q.half + e), x = q.x - q.tz * l, z = q.z + q.tx * l, p = R.project(x, z), d = Math.abs(p.lat) - p.f.half; if (d < .6 || drawn(x, z, p) < R.WATER + .4 || slope(x, z) > .42 || race9 && (taken(x, z, 6) || before(x, z) || tyred(x, z))) continue
    const pine = r() < .94 || e < 6, low9 = e < 3.4 /* beside the path only tall ones: their boughs start over a rider's head */, k = pine ? (low9 ? .64 : .42) + r() * (low9 ? .32 : .5) : 1 + r() * .6; if (plant(pine ? low9 || r() < .55 ? 'firA' : 'firB' : r() < .5 ? 'oakA' : 'oakB', x, z, k, p, pine ? 1.5 : 9.5)) solid.push({ x, z, r: pine ? .26 * k + .03 : .12 * k, kind: 'tree' })
  }
  // roadside: bushes, stones, broken rock on the cut faces
  const o = {}
  for (let s = 0; s < R.N; s += 1.1) for (const side of [-1, 1]) {
    R.frame(s, o); const e = 2.6 + r() * r() * 34, l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l, roll = r()
    if (roll > .5) continue
    const p = R.project(x, z, s); if (Math.abs(p.lat) - p.f.half < 2.3 || taken(x, z, 1) || paved(x, z)) continue
    const y = drawn(x, z, p); if (y < R.WATER + .3) continue
    const st = slope(x, z), n = noise(x * .05 + 9, z * .05); if (R.CITY && roll > .19 * (n + .4)) continue      // nobody leaves boulders in a town
    if (RACE && st <= .5 && roll >= .19 * (n + .4) * (R.PLACE.mow ? .12 : 1)) continue      // no loose rocks beside a race track
    if (st > .5 && e < 22) { if (RACE || R.CITY) continue; continue }      // on a steep face lie no stones: whatever broke off has rolled down long ago
    else if (st > .24 || R.PLACE.snow) continue                               // too steep for a bush: half of it would hang in the air
    else if (roll < .19 * (n + .4) * (R.PLACE.mow ? .12 : 1)) { if (!clear(x, z, 1.1) || p.f.path > .3 && Math.abs(p.lat) - p.f.half < 3.8) continue; const k = r(), s2 = k < .4 ? .55 + r() * .55 : k < .7 ? .5 + r() * .5 : 1.2 + r() * 1.3; put(k < .4 ? 'bushA' : k < .7 ? 'bushB' : 'bushC', x, z, s2, { y, sink: .07 + s2 * .17 + st * s2 * .3, ...lean(x, z, r() * 6.283) }) }
    else if (!R.CITY && roll < .25 && n > .45 && st < .42 && !crest9(x, z, p)) { const s2 = .15 + r() * r() * 1.0; put(['r0', 'r1', 'r2'][r() * 3 | 0], x, z, s2, { y, sink: s2 * (.18 + st * .6), ...lean(x, z, r() * 6.283) }); if (s2 > .5) solid.push({ x, z, r: s2 * .7, kind: 'rock' }) }
  }
  // the foot of every cut: scrub and fallen stone, in clumps, so the hill grows out of the ground instead of being stuck into it
  if (!R.CITY) for (let s = 0; s < R.N; s += .9) for (const side of [-1, 1]) {
    R.frame(s, o); const at = l => { const x = o.x - o.tz * l * side, z = o.z + o.tx * l * side, p = R.project(x, z, s); return [x, z, R.height(x, z, p), Math.abs(p.lat) - p.f.half] }, u = r(), v = r(), w = r(), clump = smooth(.36, .62, noise(s * .09 + side * 31, 6.6))
    const a = at(o.half + 2.7), b = at(o.half + 4.2); if ((b[2] - a[2]) / 1.5 < .42) continue
    if (u < .52 * clump) { const [x, z, y, e] = at(o.half + 2.55 + v * v * 2.6); if (e < 2.4 || !clear(x, z, 1)) continue; const k = r(), st = Math.min(1.2, slope(x, z)); if (st > .26) continue; put(k < .5 ? 'bushA' : k < .82 ? 'bushB' : 'bushC', x, z, k < .5 ? .40 + w * .55 : k < .82 ? .38 + w * .5 : .7 + w * .9, { y, sink: .10 + st * .25, ...lean(x, z, r() * 6.283) }) }
    else if (u > .80 && !RACE) { const [x, z, y, e] = at(o.half + 2.35 + v * v * 1.5); if (e < 2.2 || slope(x, z) > .4) continue; const s2 = .08 + w * w * .42; put(['r0', 'r1', 'r2'][r() * 3 | 0], x, z, s2, { y, sink: s2 * .25, ...lean(x, z, r() * 6.283) }) }
  }
  // shrubs and a few stones in patches on the open hills
  const hill = 5.2 / Math.sqrt(trees)
  for (let x = -900; x < 900; x += hill) for (let z = -800; z < 800; z += hill) {
    const px = x + (r() - .5) * hill, pz = z + (r() - .5) * hill, roll = r(), patch = smooth(.52, .74, noise(px * .031 + 5, pz * .031 + 61)); if (roll > (1 - R.forest(px, pz) * .7) * (patch * .30 + .012) * (R.PLACE.mow ? .25 : 1)) continue
    const p = R.project(px, pz), d = Math.abs(p.lat) - p.f.half, q = ground(px, pz); if (d < 30 || d > 240 || taken(px, pz, 2) || paved(px, pz) || !q || q.y < R.WATER + .5) continue; const st = slope(px, pz); if (st > .42) continue
    if (r() < (RACE ? 0 : .10)) put(['r0', 'r1', 'r2'][r() * 3 | 0], px, pz, .4 + r() * r() * 1.6, { y: q.y, sink: .25, ...lean(px, pz, r() * 6.283) }); else put(noise(px * .011 + 3, pz * .011) > .5 ? 'bushA' : 'bushB', px, pz, .5 + r() * r() * .9, { y: q.y, sink: .13 + st * .2, ...lean(px, pz, r() * 6.283) })
  }
  const all = []
  if (!R.CITY && !R.PLACE.snow && !RACE) for (const [l, parts, how] of woodFloor({ feet: FEET, trees: solid.filter(q => { if (q.kind !== 'tree') return false; const p = R.project(q.x, q.z); return R.forest(q.x, q.z) > .3 && Math.abs(p.lat) - p.f.half < 15 }), young: (g => [{ geo: shape(g.cards), mat: K.firB[0].mat }, { geo: shape(g.trunk), mat: K.firB[1].mat }])(spruce({ seed: 91, tall: 2.3, from: .10, wide: .78, core: false }, false)), berries: [{ geo: bushC.cards2, mat: K.bushC[0].mat }], bark: c => barkMat(firB, vec3(...c)), drawn, slope, taken, paved, clear, lean, few: !T.fine })) all.push(...cells(scene, l, 60, parts, how))
  if (beds.length) { const P = [], N = [], I = [], C = [], quad = (a, n, c) => { const o = P.length / 3; for (const v of a) { P.push(...v); N.push(...n); C.push(c, c, c) } I.push(o, o + 1, o + 2, o, o + 2, o + 3) }, h = .055, w = .86, i = .74, turn = ([x, y, z], k) => { for (let j = 0; j < k; j++) [x, z] = [z, -x]; return [x, y, z] }
    quad([[-i, .022, i], [i, .022, i], [i, .022, -i], [-i, .022, -i]], [0, 1, 0], 0); for (let k = 0; k < 4; k++) { const t = l => l.map(v => turn(v, k)); quad(t([[-w, h, w], [w, h, w], [i, h, i], [-i, h, i]]), [0, 1, 0], 1); quad(t([[-w, -.1, w], [w, -.1, w], [w, h, w], [-w, h, w]]), turn([0, 0, 1], k), 1); quad(t([[i, 0, i], [-i, 0, i], [-i, h, i], [i, h, i]]), turn([0, 0, -1], k), 1) }
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', P], ['normal', N], ['color', C]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); g.setIndex(I)
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .95 }), c = attribute('color', 'vec3').x, n = texture(T.noise, positionWorld.xz.mul(1.9)), n2 = texture(T.noise, positionWorld.xz.mul(.6)); m.colorNode = mix(mix(vec3(.060, .042, .028), vec3(.16, .10, .045), smoothstep(.50, .62, n.g)).mul(n2.r.mul(.7).add(.6)), vec3(.30, .29, .28).mul(n.r.mul(.4).add(.75)), c)
    all.push(...cells(scene, beds, 260, [{ geo: g, mat: m }], { cast: false, reach: 180 })) }
  // from ~400 m a tree is two crossed pictures: 4 triangles instead of 1400
  const farT = await tex('assets/plants/trees_far.webp', true), TILE = { firA: [0, 0, 128, 256], firB: [256, 0, 128, 256], oakA: [0, 256, 128, 128], oakB: [256, 256, 128, 128] }
  const crossed = (cards, [x, y, w, h]) => { cards.computeBoundingBox(); const b = cards.boundingBox, hw = Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z), t = b.max.y, P = [], N = [], U = [], C = [], I = []
    for (const v of [0, 1]) { for (const [a, c] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(v ? 0 : a * hw, c * t, v ? -a * hw : 0); N.push(v ? 0 : a * .8, .25 + c * .5, v ? -a * .8 : 0); U.push((x + v * w + (a + 1) / 2 * w) / 512, 1 - (y + (1 - c) * h) / 384); C.push(.7, c, 0) } const o = v * 4; I.push(o, o + 1, o + 2, o, o + 2, o + 3) }
    const g = new THREE.BufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); g.setIndex(I); return g }
  const farMat = (tint, thr) => { const m = leafMat({ d: farT, whole: true }, tint, thr, 0, .34, 1.12); m.receivedShadowPositionNode = positionWorld.add(sunDir.mul(3)); return m }, fF = farMat(fir.mul(vec3(.94, .90, .80)), vec3(.62, .68, .24)) /* measured against the real tree at the same place */, fO = farMat(oak.mul(vec3(1.02, .92, .86)), vec3(.98, .98, .36))
  if (R.PLACE.snow) { const top = g => { g.computeBoundingBox(); return g.boundingBox.max.y }; ['oakA', 'oakB'].forEach((k, i) => { const H = top(K[k][0].geo), wood = bareBark(i < 1); const T9 = d => bareTree(41 + i * 7, H, i ? .75 : .35, d); all.push(...cells(scene, L[k], 80, [{ geo: T9(4), mat: wood, reach: small ? 22 : 45 }, { geo: T9(3), mat: wood, from: small ? 22 : 45, reach: 520 }], {})) }) }
  const under = contactMaterial(), contacts = new Contacts(scene, under, (x, z) => { const p = R.project(x, z, contacts.hint); contacts.hint = p.s; return drawn(x, z, p) }, 90) /* the dark under riders and cars: with a low sun or none they stood on the ground as if pasted there */; const herds = (R.PLACE.snow ? ['firA', 'firB'] : ['firA', 'firB', 'oakA', 'oakB']).map((k, i) => { const [c, t, c2, t2] = K[k], M1 = MIDS[k], near = small ? 30 : 20, mid = small ? 95 : 66, last = small ? 400 : 260 /* phones take the picture at 175 m: it is as fine as what they can show of the tree there */, soft = .16   // the picture stands in the middle of the crown, light is taken nearer the sun side
    return herd(scene, L[k], [{ geo: c.geo, mat: c.mat, to: near, soft }, { geo: t.geo, mat: t.mat, to: near * 1.16 }, { geo: M1.cards1, mat: c.mat, from: near, to: mid, soft }, { geo: M1.trunk1, mat: t.mat, from: near * 1.16, to: mid }, { geo: c2.geo, mat: c.mat, from: mid, to: last, soft }, { geo: t2.geo, mat: t.mat, from: mid, to: last }, { geo: crossed(c.geo, TILE[k]), mat: i < 2 ? fF : fO, from: last, to: 1e9, soft }], [[M1.cards1, c.mat, c2.geo], [M1.trunk1, t.mat, t2.geo]], small) })
  const under2 = contactMaterial(); under2.transparent = false /* drawn right after the land and before the leaves: laid over them it made the lower half of every bush black */; for (const [k, w] of [['bushA', .62], ['bushB', .80], ['bushC', .34]]) { const b = K[k], soft = .22, to = small ? 46 : 32; herds.push(herd(scene, L[k], [{ geo: b[0].geo, mat: b[0].mat, to, soft }, { geo: b[1].geo, mat: b[1].mat, to }, { geo: b[2].geo, mat: b[0].mat, from: to, to: small ? 250 : 225, soft }], [[b[2].geo, b[0].mat]], false, .8)) /* each changes by itself: whole patches of 120 metres turned into other bushes at once */
    /* no light gets under a bush: a soft dark patch on the ground, or it seems to float */ const W = w * 1.95, c = [], p = []; for (const [a, b] of [[-W, -W], [W, -W], [W, W], [-W, W]]) { p.push(a, 0, b); c.push(a, b, w * .55, w * .55) } const g = contactGeometry(new Float32Array(p), new Float32Array(c), new Float32Array([1, 1, 1, 1].flatMap(() => [w * 1.15, R.DESERT ? .44 : .60])))
    all.push(...cells(scene, L[k].map(b => ({ ...b, y: b.y + b.low + .10 })), 120, [{ geo: g, mat: under2 }], { cast: false, reach: 70, order: .7 })) }
  /* and the earth round a big trunk is dark and full of needles: they stood on the moss like columns set down */
  if (!R.PLACE.snow && !R.CITY) for (const k of ['firA', 'firB']) { const W = 1.05, c = [], p = []; for (const [a, b] of [[-W, -W], [W, -W], [W, W], [-W, W]]) { p.push(a, 0, b); c.push(a, b, .20, .20) } const g = contactGeometry(new Float32Array(p), new Float32Array(c), new Float32Array([1, 1, 1, 1].flatMap(() => [.8, .62])))
    all.push(...cells(scene, L[k].filter(b => Math.abs(R.project(b.x, b.z).lat) < 26).map(b => ({ ...b, ...lean(b.x, b.z, b.r).extra /* lies on the slope: level, half of it hung in the air as a black rim under the trunk */, y: b.y + b.low + .025 })), 60, [{ geo: g, mat: under }], { cast: false, reach: 46 })) }
  // what falls off a cut lies at its foot: heaps of small stones where the wall is rotten, a few that rolled as far as the shoulder
  if (!R.CITY && !R.PLACE.snow && !RACE) { const r = rng(77), o = {}, chips = [], H = (x, z, s, l) => R.height(x, z, { s, lat: l, f: o }); for (let s = 0; s < R.N; s += T.fine ? .16 : .4) for (const side of [-1, 1]) { const rot = noise(s * .055 + side * 60, 4); if (r() > (rot - .34) * 1.9) continue
    const ss = s + r() * .3; R.frame(ss, o); const P = e => { const l = side * (o.half + e); return [o.x - o.tz * l, o.z + o.tx * l, l] }, h = e => { const [x, z, l] = P(e); return H(x, z, ss, l) }; let foot = 0; for (let e = 1.8, a = h(e); e < 7.5; e += .45) { const b = h(e + .45); if (b - a > .33) { foot = e; break } a = b } if (!foot) continue
    const big = r() ** (R.DESERT ? 4.5 : 7) /* under a wall of rock lie boulders too */, d = r() ** 2 * (1.5 + rot), e = Math.max(1.45, foot + .5 - d), [x, z, l] = P(e); if (taken(x, z) || paved(x, z)) continue; const s2 = .035 + r() * .075 + big * .42; if (s2 > .16 && e > foot - s2 * .8) continue /* a big one lies before the wall, it does not stick in it */; const flat = s2 > .2 ? lean(x, z, r() * 6.283) : null, it = { x, z, y: H(x, z, ss, l) - s2 * .22, s: s2, ...(flat ? { r: flat.r, ...flat.extra } : { r: r() * 6.283, rx: r() * .9, rz: r() * .9 }) } /* a big one lies on its flat side: they stood up like stacks */; if (s2 > .2) { const k = ['r0', 'r1', 'r2'][r() * 3 | 0]; if (alone(x, z, s2)) L[k].push(it) } else chips.push({ ...it, s: s2 * 1.25 }) }
    // and here and there on the open slopes, in patches where rain has washed the soil away
    for (let s = 0; s < R.N; s += (R.DESERT ? .30 : .8) * (T.fine ? 1 : 3)) for (const side of [-1, 1]) { const e = 2.6 + r() ** 1.5 * 17; R.frame(s + r() * .3, o); const l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l; if (noise(x * .16 + 21, z * .16 + 4) < (R.DESERT ? .43 : .50) /* a bare bank without one stone was a carpet */ || taken(x, z) || paved(x, z)) continue; const p = R.project(x, z, s); if (Math.abs(p.lat) - p.f.half < 2.4) continue; const y = drawn(x, z, p), s2 = .02 + r() ** 3 * (R.DESERT && e > 4 ? .17 : .11); if (y < R.WATER + .1 || crest9(x, z, p)) continue; chips.push({ x, z, y: y - s2 * .25, s: s2 * 1.25, r: r() * 6.283, rx: r() * .9, rz: r() * .9 }) }
    // the small ones: twenty flat faces each. The boulders have thousands, and there are many of these
    const g = new THREE.IcosahedronGeometry(.62, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = .72 + .62 * noise(x * 3.1 + 9, y * 2.7 + z * 3.3 + 5); p.setXYZ(i, x * k * 1.25, y * k * .72, z * k) } g.computeVertexNormals(); g.deleteAttribute('uv')
    const m = new THREE.MeshStandardNodeMaterial({ roughness: .95, flatShading: true }), t = varying(hash(instanceIndex.add(3))), us = R.PLACE.paint === 'us'; m.colorNode = (us ? mix(vec3(.30, .125, .055), vec3(.42, .27, .15), t) : mix(vec3(.165, .135, .092), vec3(.300, .252, .180), t) /* the shade under trees is lit by blue sky: grey stones were blue beads in it */).mul(hash(instanceIndex.add(71)).mul(.5).add(.75)).mul(T.fine ? texture(T.noise, positionWorld.xz.mul(3.1).add(positionWorld.y.mul(2.3))).g.mul(.9).add(.55) : 1)
    all.push(...cells(scene, chips, 32, [{ geo: g, mat: m }], { cast: false, reach: T.fine ? 60 : 32 })) }
  const rockMats = rocks.map(q => { const m = new THREE.MeshStandardNodeMaterial({ roughness: .95 }); m.normalMap = q.n; if (R.PLACE.paint === 'us') { /* as pale and dull as the wall they fell from: with the picture's own dark red they looked like wet clay */ const c = texture(q.d).rgb, l = dot(c, vec3(.4, .4, .2)).add(.004); m.colorNode = c.div(l).mul(vec3(.92, 1.02, 1.0)).clamp(0, 1.9).mul(l.pow(.62)).mul(.62); if (T.fine) { /* the cracks and grains of the rock wall lie over it: close up its own picture was soft and the stone looked like a sheet thrown over something */ const n9 = normalWorld.abs().pow(4).toVar(), w9 = n9.div(n9.x.add(n9.y).add(n9.z)), q9 = positionWorld.mul(1 / 1.9), g9 = uv => dot(texture(T.rockD, uv).rgb, vec3(.4, .4, .2)), all9 = dot(texture(T.rockD, q9.xz).level(9).rgb, vec3(.4, .4, .2)).max(.01); m.colorNode = m.colorNode.mul(g9(q9.zy).mul(w9.x).add(g9(q9.xz.add(.37)).mul(w9.y)).add(g9(q9.xy.add(.71)).mul(w9.z)).div(all9).clamp(.25, 2.1).pow(1.15)) } m.normalScale.set(.5, .5); m.roughness = 1 } else { const c = texture(q.d).rgb, l = dot(c, vec3(.4, .4, .2)).add(.004).pow(.72); m.colorNode = mix(vec3(l), c.mul(l.div(dot(c, vec3(.4, .4, .2)).add(.004))), .18).mul(vec3(.90, .80, .66)) /* in the shade only the blue sky lights a stone */ } return m })      // red rock in the desert, grey stone elsewhere
  ;['r0', 'r1', 'r2'].forEach((k, i) => all.push(...cells(scene, L[k], 160, [{ geo: rocks[i].geo, mat: rockMats[i] }], { reach: 320 })))

  // ---- grass: clumps of bent blades. A blade is a line; the shader makes it 2 to 5 mm wide, and never thinner than a pixel, so far grass does not flicker
  const blades = (n, rad, hgt, seed, keep) => {
    const q = rng(seed), P = [], N = [], C = [], I = []
    for (let i = 0; i < n; i++) {
      const a = q() * 6.283, d = Math.sqrt(q()) * rad, bx = Math.cos(a) * d, bz = Math.sin(a) * d, h = hgt * (.45 + q() * .65), t = q() * 6.283, bend = h * (.12 + q() * q() * .75), dx = Math.cos(t), dz = Math.sin(t), v = P.length / 3, hue = q()
      for (const [k, wk] of [[0, .8], [.45, 1], [.8, .6]]) for (const sd of [-1, 1]) { P.push(bx + dx * bend * k * k, h * k * (1 - .12 * k), bz + dz * bend * k * k); N.push(dx * .4, .9, dz * .4); C.push(k, hue + (i < keep ? 0 : 1), sd * wk) }
      P.push(bx + dx * bend, h * .88, bz + dz * bend); N.push(dx * .4, .9, dz * .4); C.push(1, hue + (i < keep ? 0 : 1), 0)
      I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4, v + 3, v + 5, v + 4, v + 4, v + 5, v + 6)
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g
  }
  const gm = new LeafMaterial({ side: THREE.DoubleSide, name: 'grass' }, vec3(...SUNNY)), c0 = attribute('color', 'vec3'), c = vec3(c0.x, fract(c0.y), c0.z), rnd = varying(hash(instanceIndex))
  const wp = positionWorld.xz, big = varying(texture(T.noise, wp.mul(1 / 90)).level(0).g), k = varying(c.x)
  const dry = mix(R.PLACE.paint === 'us' ? vec3(.37, .285, .165) : vec3(.24, .18, .09), vec3(.66, .53, .31), k.pow(.8)), green = mix(vec3(.07, .08, .03), vec3(.52, .52, .20), k.pow(.8))
  gm.colorNode = R.PLACE.snow ? mix(vec3(.10, .078, .05), vec3(.36, .30, .20), k).mul(rnd.mul(.4).add(.7)) : mix(dry, green, smoothstep(.45, .75, big).mul(R.DESERT ? .42 : .75).add(R.PLACE.green * .8).add(rnd.sub(.5).mul(.35)).clamp()).mul(mix(.75, 1.15, varying(c.y))).mul(mix(vec3(1), vec3(.54, .68, .33), R.PLACE.green) /* as yellow as the meadow it stands in: in darker clumps it was stuck on */)
  const gn = normalize(mix(varying(normalLocal), vec3(0, 1, 0), R.PLACE.snow ? 0 : .62)) /* a tuft takes the light of the meadow it stands in: turned away from a low sun it was black, and the next one beside it yellow */; gm.normalNode = gm.corner = rot(gn); gm.emissiveNode = gm.colorNode.mul(hemi(gn)).mul(R.PLACE.paint === 'us' ? k.mul(.50).add(.66) /* dark spikes stood in the pale gravel */ : k.mul(.65).add(.55)).mul(mix(R.DESERT ? vec3(1.34, 1.06, .74) : vec3(1.04, 1, .86), vec3(1.42, 1.16, .92) /* in the shade it was blue-green and far darker than the ground between the blades: every shadow looked like a bed of other plants */, R.PLACE.green))      /* in the shade dry grass stays the colour of its hill, not of the sky */
  const gust = sin(time.mul(2.1).add(wp.x.mul(.35)).add(wp.y.mul(.22))).add(sin(time.mul(5.3).add(rnd.mul(20))).mul(.35)).mul(.05).mul(c.x.mul(c.x))
  const fade = smoothstep(float(98 * reach), float(62 * reach), length(positionWorld.xz.sub(cameraPosition.xz)))
  const close = smoothstep(float(26 * reach), float(17 * reach), length(positionWorld.xz.sub(cameraPosition.xz))), stay = mix(float(1), close, c0.y.floor())
  const eye = cameraPosition.sub(positionLocal), dist = length(eye), pixel = dist.div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y))                    // half a pixel, in metres
  const half = max(mix(float(.0010), float(.0025), c.y), pixel.mul(.62)).mul(c.z).mul(mix(1.6, 1, close)).mul(stay), across = normalize(vec3(eye.z, 0, eye.x.negate()))
  if (!R.CITY && !R.PLACE.snow) shady(gm); gm.positionNode = positionLocal.sub(vec3(0, positionGeometry.y.mul(fade.mul(stay).oneMinus()).mul(1.4), 0)).add(vec3(gust, 0, gust.mul(.5))).add(across.mul(half))
  const BANKS = R.PLACE.green && !R.CITY && !R.PLACE.snow      /* in green country grass grows on the banks too */, DRY = R.PLACE.paint === 'us'      /* dry land: bare earth between the patches of grass */, G = [[], [], []], G2 = rng(5), G3 = rng(9), mown = (x, z, e) => !R.PLACE.mow ? 1 : !RACE ? R.PLACE.mow : lerp(R.PLACE.mow, .95, Math.max(smooth(.10, .26, slope(x, z)), smooth(2.5, 9, e)))      /* no machine cuts the grass on a bank: it was a bare, painted slope */
  // weeds in the first metre beside the tarmac, in groups: they rush past the low lens
  for (let s = 0; s < R.N; s += .5 / Math.sqrt(grass)) for (const side of [-1, 1]) {
    const e = .10 + G3() ** 1.8 * 1.5, ss = s + G3() * .5; if (noise(ss * .13 + side * 40, e * .9) < (R.PLACE.snow ? .68 : .50) + (e > .9 ? .1 : 0)) continue
    R.frame(ss, o); const l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l; if (!R.CITY && !(RACE && paved(x, z))) G[G3() < .5 ? 0 : 1].push({ x, y: R.height(x, z, { s: ss, lat: l, f: o }) - .02, z, r: G3() * 6.283, s: .25 + G3() * .30, sy: .8 + G3() * .4 })
  }
  for (let s = 0; s < R.N; s += .25 / grass) for (const side of [-1, 1]) for (let j = 0; j < 9; j++) {
    const e = 1.25 + Math.pow(G2(), 1.5) * 34, ss = s + G2() * .5; R.frame(ss, o); const l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l
    const end9 = 13 + noise(x * .047 + 5, z * .047) * 27, low9 = Math.min(1, (end9 - e) / 9) /* the tall grass runs out in bays and gets lower there: it used to stop along a line beside the whole road */; if (low9 < .12 || low9 < 1 && G2() > .35 + low9 * .65) continue
    if (noise(x * .28, z * .28) < .22 + (e < 2.2 ? .36 : BANKS && e < 4.4 ? -.13 /* it crowds the edge of the gravel, which was a ruled line */ : 0) || DRY && noise(x * .052 + 11, z * .052) < .16 + .22 * G2() || R.PLACE.snow && noise(x * .11 + 7, z * .11) < .60) continue
    const q = ground(x, z); if (!q || q.e < -.35 || (q.e > 9 && q.g > .95)) continue
    const f = q.f, y0 = q.e < 9 ? R.height(x, z, R.project(x, z, ss)) : q.y, y = e < 2.5 ? y0 : BANKS && e < 14 ? drawn(x, z, R.project(x, z, ss)) : Math.min(y0, (R.height(x - o.tz * 1.3, z + o.tx * 1.3) + R.height(x + o.tz * 1.3, z - o.tx * 1.3)) / 2 + .03)      // the drawn land cuts a sharp edge off: grass must not stand where only the sum says there is ground
    if (y < R.WATER + .2 || (q.e < 9 && Math.abs(R.height(x - o.tz * side * .6, z + o.tx * side * .6) - y) / .6 > (BANKS ? 1.6 : DRY ? .60 : .95))) continue
    const tall = lerp(.55, 1.25, noise(x * .06, z * .06 + 30)) * (1 - f * .45) * (e < 2.2 ? .55 : 1) * (.30 + .70 * low9)
    if (!taken(x, z) && !paved(x, z) && !(R.CITY && slabbed(plan, x, z)) && !(e > 6 && crest9(x, z, R.project(x, z, ss)))) G[G2() < .5 ? 0 : 1].push({ x, y: y - .03, z, r: G2() * 6.283, s: (.75 + G2() * .6) * lerp(R.CITY ? 1 : .48, 1, smooth(1.7, 3.6, e)) /* on gravel it stands in small tight tufts: blade by blade it looked like sticks poked into the ground */, sy: tall * mown(x, z, e) * lerp(R.CITY ? 1 : .62, 1, smooth(1.7, 3.6, e)), dim: !R.CITY && !R.PLACE.snow && q.g > .05 ? dim(x, z, .42) : 0 })
  }
  // a steep bank is seen straight from the front: between the few tufts of the meadow its bare, blurred ground showed
  if (BANKS) { const G4 = rng(23); for (let s = 0; s < R.N; s += .5 / grass) for (const side of [-1, 1]) { R.frame(s, o); const H = e => R.height(o.x - o.tz * side * (o.half + e), o.z + o.tx * side * (o.half + e), { s, lat: side * (o.half + e), f: o }); let was = H(2.2); for (let e = 2.2; e < 12.6; e += 1.3) { const next = H(e + 1.3), up = Math.abs(next - was) / 1.3; was = next; if (up < .26 || up > 1.5) continue
    for (let j = 0, n = Math.round(1.2 + 2.8 * smooth(.26, .6, up)); j < n; j++) { const e1 = e + G4() * 1.3, l = side * (o.half + e1), x = o.x - o.tz * l + o.tx * (G4() - .5) * .5, z = o.z + o.tx * l + o.tz * (G4() - .5) * .5; if (noise(x * .31 + 9, z * .31) < .20) continue; const p = R.project(x, z, s), y = drawn(x, z, p); if (Math.abs(p.lat) - p.f.half < 2 || y < R.WATER + .2 || taken(x, z) || paved(x, z)) continue; G[G4() < .5 ? 0 : 1].push({ x, y: y - .05, z, r: G4() * 6.283, s: .7 + G4() * .6, sy: lerp(.42, .85, noise(x * .13, z * .13 + 30)), dim: dim(x, z, .42) }) } } } }
  // and further out single high tufts, thinner and thinner: behind the strip the meadow was a bare carpet
  if (BANKS) for (let s = 0; s < R.N; s += 1.1 / grass) for (const side of [-1, 1]) for (let j = 0; j < 5; j++) {
    const e = 14 + G3() ** 1.35 * 62, ss = s + G3(); R.frame(ss, o); const l = side * (o.half + e), x = o.x - o.tz * l, z = o.z + o.tx * l; if (noise(x * .09 + 3, z * .09) < .40 + e * .0022) continue
    const p = R.project(x, z), y = drawn(x, z, p); if (Math.abs(p.lat) - p.f.half < 17 || y < R.WATER + .25 || crest9(x, z, p) || R.forest(x, z) > .45 || slope(x, z) > .55 || taken(x, z) || paved(x, z)) continue
    G[2].push({ x, y: y - .04, z, r: G3() * 6.283, s: 1.25 + G3() * 1.1, sy: lerp(.55, 1, noise(x * .06, z * .06 + 30)) * (R.PLACE.mow || 1), dim: dim(x, z, .42) })
  }
  // a low heap of needles and earth round each of them, with the very picture of the ground: the bark goes down into it along a ragged line
  if (T.fine && !R.PLACE.snow && !R.CITY && FEET.length) { const r8 = rng(62), A = 20, P = [], I = [], n9 = (a, k) => .5 + .5 * Math.sin(a * 3 + k) * Math.cos(a * 5 - k * 2) + .22 * Math.sin(a * 11 + k * 5); [[.55, .27, 0], [.98, .17, .16], [1.34, .05, .10], [1.95, -.02, 0]].forEach(([q, h, v], k) => { for (let i = 0; i < A; i++) { const a = i / A * 6.28318, m = n9(a, k * .4); P.push(Math.cos(a) * (q + (k ? (m - .5) * .22 : 0)), h + v * (m - .5), Math.sin(a) * (q + (k ? (m - .5) * .22 : 0))) } }); for (let k = 0; k < 3; k++) for (let i = 0; i < A; i++) { const a = k * A + i, b = k * A + (i + 1) % A; I.push(a, b, a + A, b, b + A, a + A) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.MeshStandardNodeMaterial({ roughness: 1 }), xz9 = positionWorld.xz; m.colorNode = texture(T.floorD, xz9.mul(1 / 3.1)).rgb.mul(vec3(.62, .55, .42)).mul(texture(T.noise, xz9.mul(1 / 1.7)).r.mul(.4).add(.72)); /* needles thin out over the ground around: with a rim the heap was a plate laid on the forest floor */ m.opacityNode = smoothstep(1.78, 1.02, length(positionGeometry.xz).add(texture(T.noise, xz9.mul(1 / .8)).g.sub(.5).mul(1.1))); m.alphaTest = .03; m.alphaToCoverage = true
    all.push(...cells(scene, FEET.map(([x, z, w, s]) => { const p = R.project(x, z, s), q = lean(x, z, r8() * 6.283); return Math.abs(p.lat) - p.f.half < w * .8 + .1 ? null : { x, z, y: drawn(x, z, p), r: q.r, ...q.extra, s: w * .42, sy: .8 + r8() * .5 } }).filter(Boolean), 60, [{ geo: g, mat: m }], { reach: 60, cast: false })) }
  if (!R.PLACE.snow && !R.CITY) { const r7 = rng(61); for (const [x0, z0, w, s] of FEET) for (let i = 0, n = small ? 4 : 12, a0 = r7() * 6.283; i < n; i++) { const a = a0 + (i + r7() * .8) / n * 6.283, d = w * (.34 + r7() * .24) /* where the bark goes into the ground, not where the roots end below it */, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, p = R.project(x, z, s); if (r7() < .12 || paved(x, z) || Math.abs(p.lat) - p.f.half < .2) continue; G[r7() < .5 ? 0 : 1].push({ x, y: drawn(x, z, p) + (small ? -.03 : .04), z, r: r7() * 6.283, s: .36 + r7() * .40, sy: .6 + r7() * .7, dim: dim(x, z, .42) }) } }
  const gg = [[blades(28, .36, .50, 3, 13), blades(13, .36, .50, 3, 13)], [blades(25, .46, .64, 4, 12), blades(12, .46, .64, 4, 12)]]                       // full clumps near the eye, a third of the blades further out
  if (G[2].length) all.push(...cells(scene, G[2], 64, [{ geo: gg[1][1], mat: gm }], { cast: false, still: false, reach: 130 }))
  G.slice(0, 2).forEach((l, i) => all.push(...cells(scene, l, 32, [{ geo: gg[i][0], mat: gm, reach: 26 }, { geo: gg[i][1], mat: gm, from: 26 }], { cast: false, still: false, reach: 100 })))

  // ---- guard rail and marker posts
  const steel = new THREE.MeshStandardNodeMaterial({ color: 0x9a9892, metalness: .75, roughness: .48 }), wood = new THREE.MeshLambertNodeMaterial(); wood.emissiveNode = vec3(.018, .016, .014)
  { // weathered timber: long grain, paler where rain and sun get at the top
    const g = positionGeometry, n = mx_noise_float(g.mul(vec3(55, 3.2, 55))).mul(.5).add(.5), split = smoothstep(.60, .72, mx_noise_float(g.mul(vec3(80, 1.7, 80)).add(9)).mul(.5).add(.5)); wood.colorNode = mix(vec3(.115, .080, .054), vec3(.27, .215, .165), n).mul(split.mul(-.65).add(1)).mul(mix(.62, 1.15, smoothstep(.1, 1.25, g.y)))
    // rail: zinc with stains, a seam and bolts where two lengths overlap at a post
    const q = varying(attribute('q', 'vec2')), a = q.x.sub(q.x.div(4).round().mul(4)), z1 = mx_noise_float(vec3(q.x.mul(9), q.y.mul(60), 0)).mul(.5).add(.5), z2 = mx_noise_float(vec3(q.x.mul(.9), q.y.mul(7), 3)).mul(.5).add(.5), streak = mx_noise_float(vec3(q.x.mul(14), q.y.mul(1.5), 7)).mul(.5).add(.5)
    const bolt = (x, y, r) => length(vec2(abs(a).sub(x), q.y.sub(y))).sub(r), d = min(min(bolt(.10, .535, .015), bolt(.10, .700, .015)), min(bolt(.24, .535, .015), min(bolt(.24, .700, .015), bolt(0, .615, .022)))), head = smoothstep(.002, -.002, d), ring = smoothstep(.012, .001, d).mul(head.oneMinus()), seam = smoothstep(.005, .0015, abs(a.sub(.34)))
    const dirt = smoothstep(.45, .8, streak.mul(.5).add(z2.mul(.5))).mul(.55).add(smoothstep(.55, .46, q.y).mul(.35))
    steel.colorNode = mix(vec3(.44, .455, .47), vec3(.27, .22, .165), dirt.clamp(0, .8)).mul(mix(.86, 1.10, z1)).mul(ring.mul(-.6).add(1)).mul(seam.mul(-.75).add(1)).mul(head.mul(.12).add(1)); steel.roughnessNode = mix(.40, .66, z2).add(dirt.mul(.3)).add(head.mul(-.08)); steel.metalnessNode = dirt.mul(-.35).add(.42).clamp(0, 1)
  }
  const rail = [], posts = [], caps = []
  const prof = [[0, .47], [-.075, .505], [-.075, .56], [0, .60], [0, .63], [-.075, .67], [-.075, .725], [0, .76]]  // W-beam: offset toward the road, height
  for (const sd of [0, 1]) { const side = sd ? 1 : -1; for (let a = 0; a < R.N; a++) if (R.RAIL[sd][a] && !R.RAIL[sd][(a + R.N - 1) % R.N]) {
    let len = 0; while (R.RAIL[sd][(a + len) % R.N]) len++
    for (let c0 = 0; c0 < len; c0 += 80) {
      const P = [], N = [], I = [], A = [], n = prof.length, end = Math.min(len, c0 + 80)
      for (let i = c0, row = 0; i <= end; i += 2, row++) {
        R.frame(a + i, o); const up = Math.min(1, Math.min(i, len - i) / 8), out9 = (1 - up) ** 2 * .55, l = side * (R.RAIL_LAT + out9), x = o.x - o.tz * l, z = o.z + o.tx * l, y = o.y + o.bank * side * R.HALF - .06, low = (1 - up) * .10      // at both ends the beam bends away from the road and stops at a striped plate
        if (!i || i >= len - 1) caps.push({ x: x - o.tx * (i ? -.04 : .04), z: z - o.tz * (i ? -.04 : .04), y: y - low, r: -Math.atan2(o.tz, o.tx), s: 1 })
        prof.forEach(([dx, h], q) => { A.push(i, h); P.push(x - o.tz * side * dx, y + h - low, z + o.tx * side * dx); const pa = prof[Math.max(0, q - 1)], pb = prof[Math.min(n - 1, q + 1)], ny = -(pb[0] - pa[0]), nx = pb[1] - pa[1], l2 = Math.hypot(nx, ny); N.push(o.tz * side * nx / l2, -ny / l2, -o.tx * side * nx / l2) })
        if (row) for (let q = 0; q < n - 1; q++) { const v = row * n + q; side > 0 ? I.push(v - n, v - n + 1, v, v, v - n + 1, v + 1) : I.push(v - n, v, v - n + 1, v, v + 1, v - n + 1) }      /* the side to the road is the front on both sides, or the light falls on it from behind */
        if (i % 4 === 0 || i >= len - 1 /* and one under the very end: the plate hung in the air */) { const l3 = side * (R.RAIL_LAT + .13 + out9); posts.push({ x: o.x - o.tz * l3, z: o.z + o.tx * l3, y: y - .5 - low, r: -Math.atan2(o.tz, o.tx), s: 1, sy: 1 }) }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); rail.push(g)
    }
  } }
  steel.side = THREE.DoubleSide
  if (caps.length) { const m = new THREE.MeshStandardNodeMaterial({ roughness: .55 }), g = positionGeometry, wear = mx_noise_float(vec3(g.y.mul(14), g.z.mul(14), 2)).mul(.5).add(.5); m.colorNode = mix(vec3(.62, .40, .03), vec3(.025), smoothstep(.48, .52, fract(g.y.add(abs(g.z)).mul(5.2)))).mul(wear.mul(.45).add(.62)); all.push(...cells(scene, caps, 240, [{ geo: new THREE.BoxGeometry(.09, .56, .40).translate(0, .60, 0), mat: m }], { reach: 320 })) }
  for (const g of rail) { const m = new THREE.Mesh(g, steel); m.castShadow = m.receiveShadow = m.static = true; m.layers.enable(STATIC); m.matrixAutoUpdate = false; m.userData.reach = 900; g.computeBoundingSphere(); scene.add(m); all.push(m) }
  const pg = new THREE.BoxGeometry(.15, 1.3, .13).translate(0, .62, 0); all.push(...cells(scene, posts, 160, [{ geo: pg, mat: wood }], { reach: 260 }))
  const marks = []; if (R.PLACE.kind !== 'circuit' && !R.CITY) for (let s = 0; s < R.N - 20 /* the last one stood beside the first */; s += 40) for (const side of [-1, 1]) if (!R.railAt(s, side) && !R.PATH[s]) { R.frame(s, o); const l = side * (R.HALF + 1.35), x = o.x - o.tz * l, z = o.z + o.tx * l; marks.push({ x, z, y: R.height(x, z), r: -Math.atan2(o.tz, o.tx), s: 1, kind: 'post' }) }
  const mg = new THREE.BoxGeometry(.04, 1.35, .11).translate(0, .325, 0), mm = new THREE.MeshStandardNodeMaterial({ roughness: .6 }); mm.colorNode = mix(vec3(.75, .74, .70), vec3(.85, .16, .04), smoothstep(.78, .785, positionGeometry.y).mul(smoothstep(.92, .915, positionGeometry.y))).mul(mix(vec3(.30, .26, .22), vec3(1), smoothstep(-.02, .34, positionGeometry.y.add(mx_noise_float(positionWorld.mul(23)).mul(.10))))) /* the road has splashed it */
  if (marks.length) all.push(...cells(scene, marks, 300, [{ geo: mg, mat: mm }], { reach: 260 })); for (const q of marks) solid.push(q.solid = { x: q.x, z: q.z, r: .05, kind: 'post', mark: q })
  const broken = [], none = new THREE.Matrix4().makeScale(0, 0, 0)

  makeSetting(scene, cells, solid, all, R.CITY ? await load('assets/signs.avif', true) : R.PLACE.kind === 'circuit' ? await load('assets/ring.webp', true) : R.PLACE.kind === 'russia' ? await load('assets/kvartal.webp', true) : null, ground, reach < .7, R.CITY ? await load('assets/shops.avif', true) : null, T); const fly = makeRoadside(scene, cells, solid, all, reach < .7, await load(`assets/road-${R.PLACE.signs === 'eu' ? 'eu' : 'us'}.webp`, true), taken, TROD, R.PLACE.kind === 'russia' ? nearPipe : undefined)

  // hits: small hash of solid things
  const H = new Map(); for (const q of solid) { const kx = Math.floor(q.x / 8), kz = Math.floor(q.z / 8); (H.get(kx + ',' + kz) || H.set(kx + ',' + kz, []).get(kx + ',' + kz)).push(q) }
  const near = (x, z) => { const a = []; const kx = Math.floor(x / 8), kz = Math.floor(z / 8); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const c = H.get((kx + i) + ',' + (kz + j)); if (c) a.push(...c) } return a }
  const cen = new THREE.Vector3(), PM = new THREE.Matrix4(), FR = new THREE.Frustum(), was = { p: new THREE.Vector3(1e9), d: new THREE.Vector3(), t: new THREE.Vector3(), f: 0 }, dir = new THREE.Vector3()
  return {
    all, near, herds, post: { geo: mg, mat: mm },
    /** while loading: one of everything is drawn, near or not, so no picture has to be unpacked in the middle of a ride */
    whole: false,
    /** a post breaks off; mend: all stand again */
    contacts,
    snap(q) { const { im, i } = q.mark, m = new THREE.Matrix4(); im.getMatrixAt(i, m); broken.push([q, m]); q.gone = true; im.setMatrixAt(i, none); im.instanceMatrix.needsUpdate = true },
    mend() { for (const [q, m] of broken.splice(0)) { q.gone = false; q.mark.im.setMatrixAt(q.mark.i, m); q.mark.im.instanceMatrix.needsUpdate = true } },
    /** fill the tree lists again when the view has moved: about 13 times a second at speed */
    see(cam, sun, bake) {
      for (const h of herds) for (const b of h.B) b.visible = bake; cam.updateMatrixWorld(); cam.getWorldDirection(dir); const t = sun.N.target.position; if (!bake && !this.whole && cam.position.distanceToSquared(was.p) < 2 && dir.dot(was.d) > .9997 && t.distanceToSquared(was.t) < 1 && Math.abs(cam.fov - was.f) < 1 && cam.aspect === was.a) return
      was.p.copy(cam.position); was.d.copy(dir); was.t.copy(t); was.f = cam.fov; was.a = cam.aspect; FR.setFromProjectionMatrix(PM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem)
      for (const h of herds) h.fill(cam.position, FR.planes, { t, right: sun.right, up: sun.up, sun: sun.dir, HW: sun.HW, HH: sun.HH }, reach < .7 ? .67 : 1, this.whole ? 1 : 0)
    }, counts: Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.length]).concat([['grass', G[0].length + G[1].length]])),
    /** hide cells out of reach */
    cull(eye, scale = 1, face = 0) { contacts.show(this.whole); fly(performance.now() * .001, eye, face); const one = this.whole && new Set(); for (const m of all) { const b = m.boundingSphere || m.geometry.boundingSphere; const d = cen.copy(b.center).distanceTo(eye) - b.radius; m.visible = d < m.userData.reach * scale && !(m.userData.from && d < m.userData.from * scale); if (one && !one.has(m.material)) { one.add(m.material); m.visible = true } } }
  }
}
