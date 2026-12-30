// The rider's phone and the hand that holds it. The hand is cut from the MakeHuman base mesh (CC0, tools/hand.mjs), smoothed, posed around the phone and given skin, nails and a fingerless glove here.
// Phone space: x right, y up, z out of the screen, metres, origin in the middle.
import { get } from './util.js'
import * as THREE from 'three/webgpu'
import { Fn, attribute, normalView, positionViewDirection, positionLocal, positionView, positionWorld, normalWorld, cameraPosition, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, dot, pow, max, min, sin, exp, length, normalize, step, texture, uv, uniform, mx_worley_noise_vec2, mx_noise_float, mx_fractal_noise_float, dFdx, dFdy, cross, fwidth, varying } from 'three/tsl'
import { sunDir } from './sky.js'
import { GLASS_GLARE } from './settings.js'
import { makeRig, skin, smoothMesh, FINGERS } from './hand.js'
import { Hands } from './hands.js'

export const SIZE = { w: .0725, h: .1560, d: .0084 }, SCREEN = { w: .0684, h: .1520 }
// found by tools/grip.mjs: palm place and tilt, then bend of each joint
export const GRIP = [-0.0286,-0.0377,-0.0259,0.8117,-0.0144,0.2207,0.0439,-0.1687,0.2975,0.2826,0.0188,0.0592,1.1625,-0.0482,0.1131,0.1072,1.1585,-0.2308,0.2813,-0.1274,0.7731,-0.2715,-0.1167,-0.7343,1.2446,-0.2783,0.0842]
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

const MARKS = [
  ['thumb', 1, .52, -.35, .0125, .00020, .62, 1], ['thumb', 1, .60, -.18, .0080, .00014, .70, 1], ['thumb', 1, .36, .30, .0100, .00034, -1.05, 0], ['thumb', 1, .86, .42, .0026, .00045, .5, 2], ['thumb', 2, .34, -.95, .0060, .00016, .25, 1], ['thumb', 2, .20, .70, .0052, .00026, 1.2, 0],
  ['index', 2, .55, 1.5, .0060, .00020, .9, 1], ['middle', 2, .45, 1.4, .0070, .00018, -.6, 1], ['middle', 2, .60, 1.9, .0042, .00030, .4, 0], ['ring', 2, .50, 1.4, .0055, .00018, .8, 1], ['ring', 1, .50, .2, .0090, .00030, -.7, 0], ['index', 1, .55, .1, .0110, .00020, .6, 1], ['pinky', 2, .50, 1.3, .0045, .00022, .3, 0]
]

async function makeHand(url, rounds) {
  const h = await (await get(url)).json(), rig = makeRig(h), n = h.p.length / 3, nb = h.bones.length, ch = 3 + nb, data = new Float32Array(n * ch), tag = h.q.map(() => 0); for (const k of h.nail) tag[k] = 1
  for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) data[i * ch + c] = h.p[i * 3 + c]; for (const [b, w] of h.w[i]) data[i * ch + 3 + b] = w }
  let M = { n, ch, data, quads: h.q, tag }; for (let i = 0; i < rounds; i++) M = smoothMesh(M)
  const N = M.n, D = M.data, rest = new Float32Array(N * 3), hem = new Float32Array(N), nail = new Float32Array(N * 3), kn = new Float32Array(N * 4), on = new Float32Array(N), cnt = new Float32Array(N), v = V()
  M.quads.forEach((q, k) => { for (const i of q) { on[i] += M.tag[k]; cnt[i]++ } })
  // where things are, measured on the flat hand: glove edge, nails, knuckles
  const fr = ['thumb', ...FINGERS].map(f => { const J = h.j[f].map(p => V(...p)), dorsal = V(...h.n[f].slice(0, 3)), mid = V(...h.n[f].slice(3)), al = J[3].clone().sub(J[2]); al.addScaledVector(dorsal, -al.dot(dorsal)).normalize(); return { f, J, dorsal, mid, al, side: V().crossVectors(al, dorsal), ids: h.bones.map((b, i) => b.slice(0, -1) === f && !b.includes('-') ? i : -1).filter(i => i >= 0), out: h.bones.map((b, i) => b.slice(0, -1) === f && !b.includes('-') && b !== 'thumb0' ? i : -1).filter(i => i >= 0), back: 0, front: 0, wide: 0 } })
  const own = new Uint8Array(N)
  for (let i = 0; i < N; i++) { const o = i * ch; let bw = -1; fr.forEach((q, k) => { let s = 0; for (const b of q.ids) s += D[o + 3 + b]; if (s > bw) { bw = s; own[i] = k } }); v.set(D[o], D[o + 1], D[o + 2]).toArray(rest, i * 3); if (on[i] === cnt[i]) { const q = fr[own[i]]; v.sub(q.mid); q.back = Math.min(q.back, v.dot(q.al)); q.front = Math.max(q.front, v.dot(q.al)); q.wide = Math.max(q.wide, Math.abs(v.dot(q.side))) } }
  for (let i = 0; i < N; i++) {
    v.fromArray(rest, i * 3); const q = fr[own[i]], J = q.J, th = q.f === 'thumb', a = th ? J[1] : J[0], b = th ? J[2] : J[1], dir = b.clone().sub(a), L = dir.length(), d = v.clone().sub(q.mid); dir.normalize(); hem[i] = (th ? .16 : .56) * L - v.clone().sub(a).dot(dir) + .02 * THREE.MathUtils.smoothstep(-q.out.reduce((t, b) => t + D[i * ch + 3 + b], 0), -.5, -.1)   // + under the glove, and all of the palm
    nail.set([(d.dot(q.al) - q.back) / (q.front - q.back), d.dot(q.side) / q.wide, on[i] / cnt[i]], i * 3)       // 0 at the root, 1 at the free edge
    const e = [1, 2].map(k => v.clone().sub(J[k]).dot(J[k + 1].clone().sub(J[k - 1]).normalize())), k = Math.abs(e[0]) < Math.abs(e[1]) ? 1 : 2; kn.set([e[0], e[1], v.clone().sub(J[k]).normalize().dot(q.dorsal), v.clone().sub(J[3]).dot(q.al)], i * 4)
  }
  // scratches and scars: finger, bone, place along it, turn around it, length, width, angle, kind (0 old and pale, 1 healing, 2 scab)
  const marks = MARKS.map(([f, k, u, turn, len, wide, ang, kind]) => {
    const q = fr[['thumb', ...FINGERS].indexOf(f)], a = q.J[k], b = q.J[k + 1], L = a.distanceTo(b), al = b.clone().sub(a).normalize(), up = q.dorsal.clone().addScaledVector(al, -q.dorsal.dot(al)).normalize(), side = V().crossVectors(al, up), n = up.clone().multiplyScalar(Math.cos(turn)).addScaledVector(side, Math.sin(turn)), c = V(); let best = -1
    for (let i = 0; i < N; i++) { if (fr[own[i]] !== q) continue; v.fromArray(rest, i * 3).sub(a); const x = v.dot(al); if (Math.abs(x - u * L) > .0015) continue; v.addScaledVector(al, -x); const d = v.dot(n) / v.length(); if (d > best) { best = d; c.fromArray(rest, i * 3) } }
    const x = V().crossVectors(al, n); return { c, n, t: al.clone().multiplyScalar(Math.cos(ang)).addScaledVector(x, Math.sin(ang)), len, wide, kind }
  })
  const idx = []; for (const q of M.quads) idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
  const geo = new THREE.BufferGeometry(); geo.setIndex(idx); geo.setAttribute('rest', new THREE.BufferAttribute(rest, 3)); geo.setAttribute('hem', new THREE.BufferAttribute(hem, 1)); geo.setAttribute('nail', new THREE.BufferAttribute(nail, 3)); geo.setAttribute('kn', new THREE.BufferAttribute(kn, 4))
  /** bends the hand and puffs the glove out over the skin */
  const fit = p => {
    const mats = {}, o = rig(p, mats), S = skin(h, mats), out = new Float32Array(N * 3), u = V(), w = V()
    for (let i = 0; i < N; i++) { const at = i * ch; w.set(0, 0, 0); let s = 0; for (let b = 0; b < nb; b++) { const k = D[at + 3 + b]; if (k > 1e-4) { s += k; w.addScaledVector(u.set(D[at], D[at + 1], D[at + 2]).applyMatrix4(S[b]), k) } } w.multiplyScalar(1 / s).applyMatrix4(o.W).toArray(out, i * 3) }
    geo.setAttribute('position', new THREE.BufferAttribute(out, 3)); geo.computeVertexNormals(); const G = geo.attributes.normal.array
    for (let i = 0; i < N; i++) { const e = hem[i], k = .0014 * THREE.MathUtils.smoothstep(e, -.0004, .0006) + .0005 * Math.exp(-(((e - .0011) / .0010) ** 2)); for (let c = 0; c < 3; c++) out[i * 3 + c] += G[i * 3 + c] * k }
    geo.computeVertexNormals(); geo.computeBoundingSphere(); return o
  }
  /** the same hand for the graphics card to bend: the four strongest bones per point, the glove already puffed out */
  const skinned = () => {
    const g = new THREE.BufferGeometry(), P = rest.slice(), I = new Uint16Array(N * 4), W = new Float32Array(N * 4); g.setIndex(idx); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.computeVertexNormals(); const G = g.attributes.normal.array
    for (let i = 0; i < N; i++) { const e = hem[i], k = .0014 * THREE.MathUtils.smoothstep(e, -.0004, .0006) + .0005 * Math.exp(-(((e - .0011) / .0010) ** 2)); for (let c = 0; c < 3; c++) P[i * 3 + c] += G[i * 3 + c] * k; const w = []; for (let b = 0; b < nb; b++) { const x = D[i * ch + 3 + b]; if (x > 1e-4) w.push([x, b]) } w.sort((a, b) => b[0] - a[0]).length = Math.min(4, w.length); const s = w.reduce((a, x) => a + x[0], 0); w.forEach(([x, b], c) => { I[i * 4 + c] = b; W[i * 4 + c] = x / s }) }
    g.computeVertexNormals(); g.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); for (const k of ['rest', 'hem', 'nail', 'kn']) g.setAttribute(k, geo.attributes[k]); return { geo: g, h, rig }
  }
  return { geo, fit, marks, skinned }
}

/** work: 0 washed this morning, 1 a long day of work. lite: the net of the skin is worked out once per point, not four times: half the program for a phone's graphics to translate */
function handMaterial(T, tone, trim, marks, work = 0, lite = false) {
  const m = new THREE.MeshPhysicalNodeMaterial(), P = attribute('rest', 'vec3'), hem = attribute('hem', 'float'), nl = attribute('nail', 'vec3'), kn = attribute('kn', 'vec4'), C = c => vec3(...new THREE.Color(c).toArray()), g2 = (x, w) => exp(x.div(w).pow(2).negate())
  const glove = smoothstep(-.0002, .0002, hem), nail = smoothstep(.35, .65, nl.z), rim = nl.z.mul(float(1).sub(nl.z)).mul(4), back = smoothstep(-.15, .55, kn.z), pad = smoothstep(.1, -.5, kn.z)
  // fine relief: the net of lines on the skin, in two sizes, longer across the finger
  const net = p => { const a = mx_worley_noise_vec2(p.mul(vec3(1, 1.7, 1)).mul(1250)), b = mx_worley_noise_vec2(p.mul(2900)); return smoothstep(0, .28, a.y.sub(a.x)).mul(.000013).add(smoothstep(0, .35, b.y.sub(b.x)).mul(.000009)) }
  const h0 = net(P).toVar(), e = .00006, g = lite ? vec3(0) : vec3(net(P.add(vec3(e, 0, 0))), net(P.add(vec3(0, e, 0))), net(P.add(vec3(0, 0, e)))).sub(h0).div(e)
  // folds over the knuckles, lines in the bends, ridges of the finger print
  const n1 = g2(kn.x, .0062), n2 = g2(kn.y, .0046).mul(.75), wob = mx_noise_float(P.mul(230)).mul(1.9).add(mx_noise_float(P.mul(900)).mul(.5)), rib = x => pow(sin(x.mul(3100).add(wob.mul(1.4))).mul(.5).add(.5), 4), fold = rib(kn.x).mul(n1).add(rib(kn.y).mul(n2)).mul(back)
  const bendAt = (x, o) => g2(x.sub(o).add(wob.mul(.00060)), .00042), bend = bendAt(kn.x, .0004).add(bendAt(kn.x, -.0016).mul(.6)).add(bendAt(kn.y, 0)).mul(pad)
  const r = length(vec2(kn.w.add(.004).mul(.8), P.z.sub(P.x).mul(.5))).add(mx_noise_float(P.mul(160)).mul(.0009)), print = sin(r.mul(6.283 / .00052)).mul(smoothstep(1.4, .5, fwidth(r).mul(6.283 / .00052))).mul(smoothstep(-.017, -.009, kn.w)).mul(pad)
  // x: old pale scar, y: healing scratch, z: scab, w: sore skin around
  const hurt = Fn(() => { const o = vec4(0).toVar(), j = mx_noise_float(P.mul(1400)), w0 = mx_noise_float(P.mul(260)); for (const q of marks) { const d = P.sub(vec3(...q.c.toArray())), b = V().crossVectors(q.t, q.n), x = dot(d, vec3(...q.t.toArray())).div(q.len / 2), y = abs(dot(d, vec3(...b.toArray())).add(w0.mul(q.kind === 2 ? .0003 : .00032)).add(x.mul(x).mul(q.len * .05))), near = step(abs(dot(d, vec3(...q.n.toArray()))), .0045), thin = float(1).sub(x.mul(x)).max(0).sqrt().mul(q.wide).mul(j.mul(.9).add(1).max(.15)), line = smoothstep(thin.mul(1.35).add(.00004), thin.mul(.55), y).mul(step(abs(x), 1)).mul(near); if (q.kind === 0) o.x.addAssign(line); else if (q.kind === 1) o.y.addAssign(line); else o.z.addAssign(line); if (q.kind) o.w.addAssign(exp(y.div(q.wide * 3 + .0004).pow(2).negate()).mul(smoothstep(1.25, .7, abs(x))).mul(near)) } return o.clamp(0, 1) })().toVar()
  const plate = mx_noise_float(vec3(nl.y.mul(9), 0, 0)).mul(.00001), big = fold.mul(-.00021).sub(bend.mul(.00026)).add(print.mul(.000016)).mul(float(1).sub(nail)).add(nail.mul(plate)).sub(rim.mul(.00012)).add(hurt.x.mul(.00004)).sub(hurt.y.mul(.00009)).add(hurt.z.mul(.00016).mul(mx_noise_float(P.mul(1800)).mul(.4).add(1)))
  const weave = texture(T.leatherN, vec2(P.z, P.y).mul(26)).xy.sub(.5), seam = g2(hem.sub(.0040), .00038), hG = weave.x.add(weave.y).mul(.00020).sub(seam.mul(.00028)).add(step(.5, sin(P.z.mul(2600))).mul(g2(hem.sub(.0040), .00032)).mul(.0002))
  const H = mix(lite ? big.add(h0.mul(float(1).sub(nail))) : big, hG, glove), fine = g.mul(float(1).sub(nail)).mul(float(1).sub(glove)), dx = dFdx(positionView), dy = dFdy(positionView), hx = dFdx(H).add(dot(fine, dFdx(P))), hy = dFdy(H).add(dot(fine, dFdy(P))), n = normalView, r1 = cross(dy, n), r2 = cross(n, dx), det = dot(dx, r1)
  const N = normalize(n.mul(abs(det)).sub(r1.mul(hx).add(r2.mul(hy)).mul(det.sign()))); m.normalNode = N
  // colour: blood under the tips and knuckles, paler lines, blotches in three sizes
  const base = C(tone), tip = smoothstep(-.016, -.002, kn.w), blood = tip.mul(.38).add(n1.add(n2).mul(back).mul(.50)).add(rim.mul(.10)).add(mx_fractal_noise_float(P.mul(110), 3).mul(.45)).add(pad.mul(.15)), blot = mx_noise_float(P.mul(420)).mul(.07).add(mx_noise_float(P.mul(1500)).mul(.05)).add(1)
  const speck = smoothstep(.62, .80, mx_noise_float(P.mul(640).add(7))).mul(back).mul(.22), lines = float(1).sub(smoothstep(.000004, .000024, h0))
  let col = mix(base.mul(vec3(.98, 1.04, 1.0)), base.mul(vec3(1.06, .66, .60)), blood.clamp(0, 1)).mul(blot).mul(float(1).sub(speck)).mul(float(1).sub(lines.mul(.07))); col = mix(col, col.mul(vec3(.62, .42, .38)), fold.mul(.45).add(bend.mul(.34)).clamp(0, 1))
  const x = nl.x, moon = smoothstep(.27, .17, x.add(nl.y.mul(nl.y).mul(.22))), free = smoothstep(.925, .985, x.add(nl.y.mul(nl.y).mul(.03))), band = g2(x.sub(.88).add(nl.y.mul(nl.y).mul(-.10)), .035)
  let pl = mix(base.mul(vec3(1.05, .97, .93)), base.mul(vec3(1.14, 1.14, 1.16)), moon.mul(.35)); pl = mix(pl, base.mul(vec3(1.02, .84, .78)), band.mul(.35)); pl = mix(pl, vec3(.62, .54, .44), free.mul(.55)).mul(mx_noise_float(P.mul(500)).mul(.05).add(1))
  const freck = smoothstep(.60, .74, mx_noise_float(P.mul(330).add(31))).mul(.20).mul(float(1).sub(pad)), dirt = smoothstep(.05, .6, mx_fractal_noise_float(P.mul(190).add(5), 3)).mul(.10).add(fold.add(bend).clamp(0, 1).mul(.18))   // sun spots, road dust in the lines
  col = col.mul(mix(vec3(1), vec3(.62, .46, .36), freck)).mul(mix(vec3(1), vec3(.45, .38, .32), dirt)); col = mix(col, base.mul(vec3(1.05, .60, .52)), hurt.w.mul(.42)); col = mix(col, base.mul(vec3(1.16, 1.10, 1.08)), hurt.x.mul(.62)); col = mix(col, vec3(.26, .055, .036), hurt.y.mul(.70)); col = mix(col, vec3(.085, .020, .014), hurt.z.mul(.88))
  col = mix(col, pl, nail).mul(mix(vec3(1), vec3(.70, .62, .57), rim.mul(.75))); let hide = mix(vec3(.0085, .009, .010), C(trim), smoothstep(.0012, .0009, hem)), foul = float(0), rub = float(0)
  if (work) { // black in the folds, round and under the nails, smears on the back; the glove rubbed pale at the knuckles, cracked and dusty
    const patch = smoothstep(-.05, .55, mx_fractal_noise_float(P.mul(75).add(11), 3)), smear = smoothstep(.10, .55, mx_noise_float(P.mul(vec3(420, 95, 260)).add(3))), dust = smoothstep(-.15, .6, mx_fractal_noise_float(P.mul(48).add(23), 3)), row = g2(P.y.add(.106), .016).mul(smoothstep(.004, -.010, P.x)), crack = mx_worley_noise_vec2(P.mul(vec3(1, .55, 1)).mul(330)), split = smoothstep(.16, .02, crack.y.sub(crack.x))
    foul = patch.mul(.30).add(smear.mul(back).mul(.34)).add(fold.mul(.55)).add(bend.mul(.75)).add(lines.mul(.30)).add(rim.mul(.55)).mul(work).clamp(0, .82); col = mix(col, vec3(.062, .048, .036), foul.mul(float(1).sub(nail.mul(.55)))); col = mix(col, vec3(.045, .036, .028), nail.mul(free).mul(.85 * work))
    rub = smoothstep(-.1, .5, mx_noise_float(P.mul(vec3(900, 260, 900)))).mul(row.mul(.9).add(g2(kn.x, .010).mul(back).mul(.5)).add(patch.mul(.10)).add(g2(hem.sub(.0011), .0016).mul(.5))).clamp(0, 1).mul(work); hide = mix(hide, vec3(.115, .098, .082), rub.mul(.75)); hide = mix(hide, vec3(.085, .073, .058), dust.mul(mx_noise_float(P.mul(1300)).mul(.5).add(.5)).mul(.26 * work)).mul(float(1).sub(split.mul(.55 * work)))
  }
  m.colorNode = mix(col, hide, glove)
  m.roughnessNode = mix(mix(float(.47).add(lines.mul(.10)).sub(tip.mul(.05)).add(mx_noise_float(P.mul(300)).mul(.05)), float(.27), nail).add(foul.mul(.25)), float(.62).add(rub.mul(.22)), glove); m.specularIntensityNode = mix(mix(float(.75), float(1), nail), float(.4), glove)
  // light that travels inside the flesh: soft red edge where the sun ends, glow through thin parts against it
  const v = normalize(cameraPosition.sub(positionWorld)), d = dot(normalWorld, sunDir), soft = saturate(d.add(.42).div(1.42)).pow(2).sub(saturate(d)).max(0), thru = pow(saturate(dot(v, sunDir.negate())), 3).mul(pow(float(1).sub(saturate(dot(normalWorld, v))), 2))
  m.emissiveNode = base.mul(vec3(1.0, .26, .12)).mul(soft.mul(1.1).add(thru.mul(1.0)).add(.012)).mul(float(1).sub(glove)).mul(float(1).sub(nail.mul(.6))); return m
}

const slab = (w, h, r, d, b) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); return b === undefined ? new THREE.ShapeGeometry(s, 12) : new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 5, curveSegments: 12 }).translate(0, 0, -d / 2 + b) }

export async function makePhone(T, canvas, renderer, { tone = 0xb9917f, trim = 0x2a2c30, rounds = 2, lite = false } = {}) {
  const root = new THREE.Group(), { w, h, d } = SIZE, metal = new THREE.MeshPhysicalNodeMaterial({ color: 0x8b8d92, metalness: 1, roughness: .28 }), glass = new THREE.MeshPhysicalNodeMaterial({ color: 0x050506, roughness: .09, clearcoat: 1, clearcoatRoughness: .02 })
  const frame = new THREE.Mesh(slab(w, h, .0108, d, .0022), metal), front = new THREE.Mesh(slab(w - .0018, h - .0018, .0100, .0008, .0003), glass); front.position.z = d / 2 - .0002; const back = new THREE.Mesh(slab(w - .0018, h - .0018, .0100, .0008, .0003), new THREE.MeshPhysicalNodeMaterial({ color: 0x1b2a33, roughness: .35, clearcoat: .6 })); back.position.z = -d / 2 + .0002
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter
  const sg = slab(SCREEN.w, SCREEN.h, .0084), p = sg.attributes.position, U = sg.attributes.uv; for (let i = 0; i < p.count; i++) U.setXY(i, p.getX(i) / SCREEN.w + .5, p.getY(i) / SCREEN.h + .5)
  const lit = uniform(1.35), sm = new THREE.MeshPhysicalNodeMaterial({ color: 0x000000, roughness: .08 }); sm.specularIntensity = .42; { const q = positionLocal, rub = mx_fractal_noise_float(vec3(q.x.mul(95).add(q.y.mul(38)), q.y.mul(60), 3), 3), thumb = smoothstep(.030, .004, length(vec3(q.x.add(.004), q.y.add(.030).mul(.62), 0))); sm.roughnessNode = smoothstep(-.05, .5, rub).mul(thumb.mul(.26).add(.10)).add(.055) } /* a finger has been over it */ sm.emissiveNode = texture(tex, uv()).rgb.mul(lit)
  const shine = uniform(0); sm.specularIntensityNode = mix(float(.05), float(.42), shine)
  if (GLASS_GLARE) { // a window somewhere above, in the glass: two stripes that run over it while the phone tilts, and lie beyond its edge when it stands upright
    const R = normalView.mul(dot(normalView, positionViewDirection).mul(2)).sub(positionViewDirection), s = R.y.add(R.x.mul(.38)), at = (c, w) => smoothstep(w, w * .55, abs(s.sub(c))), soft = exp(s.sub(.82).div(.20).pow(2).negate())
    sm.emissiveNode = sm.emissiveNode.add(vec3(.80, .90, 1).mul(at(.80, .085).mul(.62).add(at(.98, .035).mul(.40)).add(soft.mul(.16))).mul(shine).mul(GLASS_GLARE)) }
  const screen = new THREE.Mesh(sg, sm); screen.position.z = d / 2 + .00065
  const hole = new THREE.Mesh(new THREE.CircleGeometry(.0017, 24), new THREE.MeshBasicNodeMaterial({ color: 0x000000 })); hole.position.set(0, SCREEN.h / 2 - .0042, d / 2 + .0008)
  { const y = abs(positionLocal.y), band = smoothstep(.00055, .00035, abs(y.sub(h / 2 - .0135))); metal.colorNode = mix(vec3(.258, .266, .287), vec3(.05, .052, .056), band); metal.roughnessNode = float(.28).add(band.mul(.4)); metal.metalnessNode = float(1).sub(band) }   // the lines of the antenna
  const ear = new THREE.Mesh(new THREE.CapsuleGeometry(.00028, .0085, 3, 8).rotateZ(Math.PI / 2), new THREE.MeshBasicNodeMaterial({ color: 0x010101 })); ear.position.set(0, h / 2 - .0013, d / 2 + .0006)
  const keys = new THREE.Group(); for (const [y, l] of [[.030, .018], [.006, .010]]) { const k = new THREE.Mesh(new THREE.CapsuleGeometry(.0011, l, 4, 10), metal); k.position.set(w / 2 + .0002, y, 0); keys.add(k) }
  const hand = await makeHand('assets/hand/hand.json', rounds), hm = new THREE.Mesh(hand.geo, handMaterial(T, tone, trim, hand.marks, 0, lite)); let grip = hand.fit(GRIP); root.add(frame, front, back, screen, hole, ear, keys, hm); root.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false } }); screen.castShadow = hole.castShadow = ear.castShadow = false
  let twin = null; const small = () => twin ||= new THREE.Group().add(...[frame, front, back, screen, hole].map(m => m.clone()))      // the same phone without the hand: he falls with it
  return { root, small, screen, tex, lit, shine, hand: hm, get wrist() { return grip.wrist }, get dir() { return grip.dir }, fit(g) { grip = hand.fit(g) }, pair: (work = 1) => new Hands(hand.skinned(), handMaterial(T, tone, trim, hand.marks, work, lite)) }
}
