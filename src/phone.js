// The rider's phone and the hand that holds it. The hand is the generic WebXR hand (MIT), smoothed, posed around the phone and given skin, nails and a fingerless glove here.
// Phone space: x right, y up, z out of the screen, metres, origin in the middle.
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Fn, attribute, positionGeometry as pg, normalLocal, normalView, positionView, positionWorld, normalWorld, cameraPosition, vec2, vec3, float, mix, smoothstep, saturate, abs, dot, pow, max, min, sin, exp, length, normalize, step, texture, uv, uniform, mx_worley_noise_float, mx_noise_float, dFdx, dFdy, cross, faceDirection } from 'three/tsl'
import { sunDir } from './sky.js'

export const SIZE = { w: .0725, h: .1560, d: .0084 }, SCREEN = { w: .0684, h: .1520 }
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), F = ['index', 'middle', 'ring', 'pinky'], AX = V(1, 0, 0), AZ = V(0, 0, 1)
// found by tools/grip.mjs: palm place and tilt, then bend of each joint
export const GRIP = [-0.0259, -0.0341, -0.0258, 0.8914, -0.038, 0.1992, 0.2732, -0.0097, 0.3173, -0.0848, 0.2928, 0.2933, 1.2352, 0.0633, 0.195, 0.554, 1.2128, 0.2601, 0.1495, 0.2798, 1.134, 0.2651, -0.036, 0.0404, -0.2661, -0.36]

/** one step of Loop subdivision on every channel at once (position and bone weights) */
function subdivide({ n, ch, data, idx }) {
  const E = new Map(), key = (a, b) => a < b ? a * n + b : b * n + a, nb = Array.from({ length: n }, () => []), out = []
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3], c = idx[t + (k + 2) % 3], q = key(a, b); let e = E.get(q); if (!e) { e = { a, b, o: [], i: 0 }; E.set(q, e); nb[a].push([b, e]); nb[b].push([a, e]) } e.o.push(c) }
  const m = n + E.size, D = new Float32Array(m * ch); let i = n
  for (let v = 0; v < n; v++) { const edge = nb[v].filter(x => x[1].o.length < 2); if (edge.length >= 2) for (let c = 0; c < ch; c++) D[v * ch + c] = data[v * ch + c] * .75 + (data[edge[0][0] * ch + c] + data[edge[1][0] * ch + c]) * .125; else { const k = nb[v].length, be = k === 3 ? 3 / 16 : 3 / (8 * k); for (let c = 0; c < ch; c++) { let s = 0; for (const [u] of nb[v]) s += data[u * ch + c]; D[v * ch + c] = data[v * ch + c] * (1 - k * be) + s * be } } }
  for (const e of E.values()) { e.i = i++; for (let c = 0; c < ch; c++) D[e.i * ch + c] = e.o.length < 2 ? (data[e.a * ch + c] + data[e.b * ch + c]) * .5 : (data[e.a * ch + c] + data[e.b * ch + c]) * .375 + (data[e.o[0] * ch + c] + data[e.o[1] * ch + c]) * .125 }
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], x = E.get(key(a, b)).i, y = E.get(key(b, c)).i, z = E.get(key(c, a)).i; out.push(a, x, z, x, b, y, z, y, c, x, y, z) }
  return { n: m, ch, data: D, idx: out }
}

async function makeHand(url) {
  const gltf = await new GLTFLoader().loadAsync(url); let sm; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(o => { if (o.isSkinnedMesh) sm = o })
  const g = sm.geometry, P = g.attributes.position, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight, bones = sm.skeleton.bones.map(b => b.name.replace(/_/g, '-')), nb = bones.length, B = {}; sm.skeleton.bones.forEach(b => { B[b.name] = b.getWorldPosition(V()) })
  // weld
  const map = new Map(), re = [], rows = []; for (let i = 0; i < P.count; i++) { const v = V().fromBufferAttribute(P, i).applyMatrix4(sm.matrixWorld), k = [v.x, v.y, v.z].map(x => Math.round(x * 2e5)).join(); let q = map.get(k); if (q === undefined) { q = rows.length; map.set(k, q); const r = new Float32Array(3 + nb); r[0] = v.x; r[1] = v.y; r[2] = v.z; for (let c = 0; c < 4; c++) r[3 + SI.getComponent(i, c)] += SW.getComponent(i, c); rows.push(r) } re.push(q) }
  const src = [...g.index.array].map(i => re[i]), idx = []; for (let t = 0; t < src.length; t += 3) if (src[t] !== src[t + 1] && src[t + 1] !== src[t + 2] && src[t] !== src[t + 2]) idx.push(src[t], src[t + 1], src[t + 2])
  let M = { n: rows.length, ch: 3 + nb, data: new Float32Array(rows.length * (3 + nb)), idx }; rows.forEach((r, i) => M.data.set(r, i * (3 + nb))); M = subdivide(subdivide(M))
  const at = (f, s) => B[f === 'thumb' ? 'thumb-' + s : f + '-finger-' + s], chain = f => (f === 'thumb' ? ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip'] : ['phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']).map(s => at(f, s))
  const T = chain('thumb'), TB = V().crossVectors(T[2].clone().sub(T[1]), T[3].clone().sub(T[2])).normalize()
  /** moves every point: joint k of a finger turns by q[k] about its own place */
  const pose = p => {
    const M4 = {}, a = p[3], f = V(Math.sin(a), Math.cos(a), 0), t = V().crossVectors(AZ, f), H = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(AZ, f.clone().negate(), t.clone().negate())).premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(p[4], p[5], 0)))
    const put = (name, from, to, q) => { M4[name] = new THREE.Matrix4().makeTranslation(to.x, to.y, to.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(q)).multiply(new THREE.Matrix4().makeTranslation(-from.x, -from.y, -from.z)) }
    F.forEach((g, i) => { const [m, pi, d, s] = p.slice(6 + i * 4, 10 + i * 4), J = chain(g), Q = new THREE.Quaternion().setFromAxisAngle(AX, s), o = J[0].clone(); [m, pi, d].forEach((x, k) => { Q.multiply(new THREE.Quaternion().setFromAxisAngle(AZ, x)); put(g + k, J[k], o, Q); o.add(J[k + 1].clone().sub(J[k]).applyQuaternion(Q)) }) })
    const [fl, ab, m, ip] = p.slice(22), dir = T[1].clone().sub(T[0]).normalize(), Q = new THREE.Quaternion().setFromAxisAngle(V().crossVectors(dir, AX).normalize(), fl).premultiply(new THREE.Quaternion().setFromAxisAngle(AX, ab)), o = T[0].clone(); put('thumb0', T[0], o, Q); o.add(T[1].clone().sub(T[0]).applyQuaternion(Q)); [m, ip].forEach((x, k) => { Q.multiply(new THREE.Quaternion().setFromAxisAngle(TB, x)); put('thumb' + (k + 1), T[k + 1], o, Q); o.add(T[k + 2].clone().sub(T[k + 1]).applyQuaternion(Q)) })
    const I = new THREE.Matrix4(), mats = bones.map(b => { const f = b.split('-')[0]; if (f === 'wrist') return I; const s = b.includes('metacarpal') ? -1 : b.includes('proximal') ? 0 : b.includes('intermediate') ? 1 : 2; return f === 'thumb' ? M4['thumb' + (s === -1 ? 0 : s === 0 ? 1 : 2)] : s < 0 ? I : M4[f + s] })
    const W = new THREE.Matrix4().compose(V(p[0], p[1], p[2]), H, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(.033, .02, -.006)), out = new Float32Array(M.n * 3), v = V(), u = V(), w = V()
    for (let i = 0; i < M.n; i++) { const o = i * M.ch; w.set(0, 0, 0); let s = 0; for (let b = 0; b < nb; b++) { const k = M.data[o + 3 + b]; if (k > 1e-4) { s += k; u.set(M.data[o], M.data[o + 1], M.data[o + 2]).applyMatrix4(mats[b]); w.addScaledVector(u, k) } } v.copy(w).multiplyScalar(1 / s).applyMatrix4(W); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z }
    return { out, wrist: B.wrist.clone().applyMatrix4(W), dir: V(0, 1, 0).transformDirection(W) }
  }
  // where things are, measured on the flat hand: glove edge, nails, knuckles
  const hem = new Float32Array(M.n), nail = new Float32Array(M.n * 3), kn = new Float32Array(M.n * 3), v = V(), rest = new Float32Array(M.n * 3)
  const fr = [...F, 'thumb'].map(f => { const J = chain(f), al = J[3].clone().sub(J[2]).normalize(), dorsal = f === 'thumb' ? V().crossVectors(TB, al).negate() : V(-1, 0, 0); dorsal.addScaledVector(al, -dorsal.dot(al)).normalize(); return { f, J, al, dorsal, side: V().crossVectors(al, dorsal).normalize(), tip: 0 } })
  const own = new Uint8Array(M.n)
  for (let i = 0; i < M.n; i++) { const o = i * M.ch; let bf = 0, bw = -1; fr.forEach((q, k) => { let s = 0; bones.forEach((b, j) => { if (b.startsWith(q.f)) s += M.data[o + 3 + j] }); if (s > bw) { bw = s; bf = k } }); own[i] = bf; v.set(M.data[o], M.data[o + 1], M.data[o + 2]); rest.set([v.x, v.y, v.z], i * 3); const q = fr[bf]; q.tip = Math.max(q.tip, v.clone().sub(q.J[2]).dot(q.al)) }
  for (let i = 0; i < M.n; i++) {
    v.fromArray(rest, i * 3); const q = fr[own[i]], J = q.J, th = q.f === 'thumb', a = th ? J[1] : J[0], b = th ? J[2] : J[1], dir = b.clone().sub(a), L = dir.length(); dir.normalize(); const s = v.clone().sub(a).dot(dir); hem[i] = (th ? .10 : .52) * L - s                                     // + under the glove
    const d = v.clone().sub(J[2]); nail.set([d.dot(q.al) - (q.tip - .0085), d.dot(q.side), d.dot(q.dorsal)], i * 3)
const e = [1, 2].map(k => v.clone().sub(J[k]).dot(J[k].clone().sub(J[k - 1]).normalize())), k = Math.abs(e[0]) < Math.abs(e[1]) ? 1 : 2; kn.set([e[0], e[1], v.clone().sub(J[k]).normalize().dot(q.dorsal)], i * 3)
  }
  const geo = new THREE.BufferGeometry(); geo.setIndex(M.idx); geo.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('hem', new THREE.BufferAttribute(hem, 1)); geo.setAttribute('nail', new THREE.BufferAttribute(nail, 3)); geo.setAttribute('kn', new THREE.BufferAttribute(kn, 3))
  return { geo, pose, fit(p) { // set the pose, puff the glove out over the skin
    const { out, wrist, dir } = pose(p); geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); geo.computeVertexNormals(); const N = geo.attributes.normal.array
    for (let i = 0; i < M.n; i++) { const h = hem[i], k = .0004 + .0014 * THREE.MathUtils.smoothstep(h, -.0006, .0006) + .0006 * Math.exp(-(((h - .0012) / .0011) ** 2)); for (let c = 0; c < 3; c++) out[i * 3 + c] += N[i * 3 + c] * k }
    geo.computeVertexNormals(); geo.computeBoundingSphere(); return { wrist, dir }
  } }
}

/** bump from a height in metres, by screen derivatives */
const bump = h => Fn(() => { const p = positionView, n = normalView, dx = dFdx(p), dy = dFdy(p), r1 = cross(dy, n), r2 = cross(n, dx), det = dot(dx, r1), g = r1.mul(dFdx(h)).add(r2.mul(dFdy(h))).mul(det.sign()); return normalize(n.mul(abs(det)).sub(g)) })()

function handMaterial(T, tone) {
  const m = new THREE.MeshPhysicalNodeMaterial(), P = attribute('rest', 'vec3'), hem = attribute('hem', 'float'), nl = attribute('nail', 'vec3'), kn = attribute('kn', 'vec3'), C = c => vec3(...new THREE.Color(c).toArray())
  const glove = smoothstep(-.00025, .00025, hem)
  // nail plate: rounded box in finger space, on the back of the last joint
  const nx = nl.x, ny = abs(nl.y), up = smoothstep(.0002, .0014, nl.z), ds = length(max(vec2(ny.sub(.0050 - .0026), abs(nx.sub(.0006)).sub(.0060 - .0026)), 0)).sub(.0026), nail = smoothstep(.0002, -.0002, ds).mul(up), groove = exp(ds.mul(1900).pow(2).negate()).mul(up), moon = smoothstep(-.0026, -.0034, nx.sub(ny.mul(ny).mul(60))), free = smoothstep(.0052, .0056, nx)
  // skin relief: fine cells, creases on the knuckles
  const cells = mx_worley_noise_float(P.mul(900)).mul(.000045).add(mx_worley_noise_float(P.mul(380)).mul(.00005)), dors = smoothstep(.1, .7, kn.z), at = x => exp(x.mul(150).pow(2).negate()), n1 = at(kn.x), n2 = at(kn.y).mul(.7), near = max(n1, n2), wob = mx_noise_float(P.mul(260)).mul(1.6), rib = x => pow(sin(x.mul(2700).add(wob)).mul(.5).add(.5), 3), crease = rib(kn.x).mul(n1).add(rib(kn.y).mul(n2)).mul(dors), fl = x => exp(x.mul(900).pow(2).negate()), fold = fl(kn.x).add(fl(kn.y)).mul(float(1).sub(dors))
  const skinH = cells.sub(crease.mul(.00022)).sub(fold.mul(.0004)).mul(float(1).sub(nail)).add(nail.mul(.00045)).sub(groove.mul(.00030))
  const weave = texture(T.leatherN, vec2(P.z, P.y).mul(26)).xy.sub(.5), gloveH = weave.x.add(weave.y).mul(.00022).add(exp(hem.sub(.0042).mul(2600).pow(2).negate()).mul(-.0003)).add(step(.5, sin(P.z.mul(2600))).mul(exp(hem.sub(.0042).mul(3000).pow(2).negate())).mul(.0002))
  m.normalNode = bump(mix(skinH, gloveH, glove))
  const base = C(tone), red = near.mul(.55).mul(dors).add(smoothstep(-.012, .004, nx).mul(.45)).clamp(), blot = mx_noise_float(P.mul(120)).mul(.10).add(mx_noise_float(P.mul(420)).mul(.06)).add(1)
  let skin = mix(base, base.mul(vec3(1.10, .74, .66)), red).mul(blot).mul(float(1).sub(crease.mul(.28))).mul(float(1).sub(fold.mul(.3))); const plate = mix(mix(base.mul(vec3(1.18, .96, .92)), vec3(.80, .66, .58), moon.mul(.16)), vec3(.80, .70, .60), free.mul(.7))
  skin = mix(skin, plate, nail).mul(float(1).sub(groove.mul(.35))); m.colorNode = mix(skin, mix(vec3(.030, .031, .034), C(0xf0560c).mul(.8), smoothstep(.0011, .0008, hem)), glove)
  m.roughnessNode = mix(mix(float(.50).add(cells.mul(2200)), float(.24), nail), float(.62), glove); m.sheenNode = vec3(.05); m.clearcoatNode = nail.mul(float(1).sub(glove)).mul(.5); m.clearcoatRoughnessNode = float(.2)
  // light leaking through the flesh: edges glow red against the low sun
  const v = normalize(cameraPosition.sub(positionWorld)), back = pow(saturate(dot(v, sunDir.negate())), 3), rim = pow(float(1).sub(saturate(dot(normalWorld, v))), 2.2), wrap = saturate(dot(normalWorld, sunDir).add(.45).div(1.45))
  m.emissiveNode = base.mul(vec3(1.0, .30, .14)).mul(wrap.mul(.20).add(back.mul(rim).mul(1.1))).mul(float(1).sub(glove)); return m
}

const slab = (w, h, r, d, b) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return b === undefined ? new THREE.ShapeGeometry(s, 12) : new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 12 }).translate(0, 0, -d / 2 + b) }

export async function makePhone(T, canvas, renderer, { tone = 0xc48a68 } = {}) {
  const root = new THREE.Group(), { w, h, d } = SIZE, metal = new THREE.MeshPhysicalNodeMaterial({ color: 0x8b8d92, metalness: 1, roughness: .28 }), glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x050506, roughness: .09, clearcoat: 1, clearcoatRoughness: .02 })
  const frame = new THREE.Mesh(slab(w, h, .0108, d, .0022), metal), front = new THREE.Mesh(slab(w - .0018, h - .0018, .0100, .0008, .0003), glass); front.position.z = d / 2 - .0002; const back = new THREE.Mesh(slab(w - .0018, h - .0018, .0100, .0008, .0003), new THREE.MeshPhysicalNodeMaterial({ color: 0x1b2a33, roughness: .35, clearcoat: .6 })); back.position.z = -d / 2 + .0002
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter
  const sg = slab(SCREEN.w, SCREEN.h, .0084), p = sg.attributes.position, U = sg.attributes.uv; for (let i = 0; i < p.count; i++) U.setXY(i, p.getX(i) / SCREEN.w + .5, p.getY(i) / SCREEN.h + .5)
  const lit = uniform(1.35), sm = new THREE.MeshPhysicalNodeMaterial({ color: 0x000000, roughness: .08 }); sm.specularIntensity = .32; sm.emissiveNode = texture(tex, uv()).rgb.mul(lit); const screen = new THREE.Mesh(sg, sm); screen.position.z = d / 2 + .00065
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.0017, 24), new THREE.MeshBasicNodeMaterial({ color: 0x000000 })); hole.position.set(0, SCREEN.h / 2 - .0042, d / 2 + .0008)
  const keys = new THREE.Group(); for (const [y, l] of [[.030, .018], [.006, .010]]) { const k = new THREE.Mesh(new THREE.CapsuleGeometry(.0011, l, 4, 10), metal); k.position.set(w / 2 + .0002, y, 0); keys.add(k) }
  const hand = await makeHand('assets/hand/left.glb'), hm = new THREE.Mesh(hand.geo, handMaterial(T, tone)); let grip = hand.fit(GRIP); root.add(frame, front, back, screen, hole, keys, hm); root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } }); screen.castShadow = hole.castShadow = false
  return { root, screen, tex, lit, hand: hm, get wrist() { return grip.wrist }, get dir() { return grip.dir }, fit(g) { grip = hand.fit(g) } }
}
