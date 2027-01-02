// What people put along a road, and the birds above it: power line, bend signs, chevrons, vultures.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraProjectionMatrix, clamp, cross, float, hash, instanceIndex, length, max, mix, mx_noise_float, normalize, normalLocal, positionGeometry, positionLocal, screenSize, smoothstep, texture, uv, varying, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as R from './road.js'
import { rng } from './util.js'
import { STATIC } from './sky.js'
import { EDGE } from './leaf.js'

const POLE = 45, TOP = 8.7
/** sharp bends: [{a, e, c}] first metre, last metre, strongest curve (+ = right) */
export const BENDS = (() => {
  const l = []; let b = null; if (R.TOWN) return l
  for (let s = 0; s < R.N; s++) { const c = R.CURV[s]; if (Math.abs(c) > 1 / 80) { if (b && Math.sign(b.c) === Math.sign(c)) { b.e = s; if (Math.abs(c) > Math.abs(b.c)) b.c = c } else l.push(b = { a: s, e: s, c }) } else if (b && s - b.e > 12) b = null }
  return l
})()

/** flat board facing +z, picture taken from [x, y, w, h] of the sheet */
const board = (w, h, y, [u, v, uw, vh], turn = 0) => {
  const g = new THREE.PlaneGeometry(w, h), U = g.attributes.uv, a = turn, cx = u + uw / 2, cy = v + vh / 2
  for (let i = 0; i < 4; i++) { const p = (U.getX(i) - .5) * (turn ? .72 : 1), q = (U.getY(i) - .5) * (turn ? .72 : 1), X = p * Math.cos(a) - q * Math.sin(a), Yy = p * Math.sin(a) + q * Math.cos(a); U.setXY(i, (cx + X * uw) / 1024, 1 - (cy - Yy * vh) / 512) }
  return g.rotateZ(turn).translate(0, y, .034)
}

/** where the poles of the power line stand */
function strung(r, blocked) { const poles = [], o = {}, RU = R.PLACE.kind === 'russia'
  for (let s = 20; s < R.N - 20; s += POLE) {
    // on the flattest ground there is beside the road at this place: the crest or the foot of a cut, never the middle of its face
    let best = null, least = 1e9; for (const ds of RU ? [0, 5, -5, 10, -10] : [0, 5, -5, 10, -10, 16, -16, 22]) for (const l of RU ? [9.6, 8.8, 10.6, 12, 13.4] : [10.6, 11.6, 12.5, 13.5, 14.5, 16, 9.4, 8.7]) { R.frame(s + ds, o); const x = o.x - o.tz * l, z = o.z + o.tx * l, y = R.height(x, z); if (y < R.WATER + .4 || Math.abs(R.project(x, z).lat) < 8.6) continue; const steep = Math.max(.35, Math.hypot(R.height(x + .8, z) - R.height(x - .8, z), R.height(x, z + .8) - R.height(x, z - .8))) + Math.abs(l - (RU ? 9.6 : 10.6)) * .02 + Math.abs(ds) * .008 + (RU ? blocked(x, z, poles[poles.length - 1]) : 0); if (steep < least) { least = steep; best = { x, y, z } } }
    if (best && (RU || least < .86 /* never in the face of a cut */)) poles.push({ ...best, s, r: -Math.atan2(o.tz, o.tx), rx: (r() - .5) * (RU ? .15 : .05), rz: (r() - .5) * (RU ? .11 : .05) })
  }
  // where the line would run through a hill or hang too low, one more pole stands on the highest spot between the two
  if (R.DESERT) for (let i = 0, more = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1], d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 16 || d > POLE * 4 || more > 60) continue
    let top = -.0, at = null; for (let k = 5; k < 24; k++) { const t = k / 28, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = R.height(x, z), e9 = y - (a.y + (b.y - a.y) * t + TOP - 2.7 - .75 * (d / POLE) ** 2 * 4 * t * (1 - t)), e = e9 > 0 ? Math.max(.01, e9 - Math.max(0, Math.hypot(R.height(x + .8, z) - R.height(x - .8, z), R.height(x, z + .8) - R.height(x, z - .8)) - .6) * 3) /* rather on the top than half way up a wall of rock */ : e9; if (e > top && y > R.WATER + .4 && Math.abs(R.project(x, z).lat) > 8.4) { top = e; at = { x, y, z, s: a.s + (b.s - a.s) * t } } }
    if (at) { poles.splice(i + 1, 0, { ...at, r: (a.r + b.r) / 2 + (Math.abs(a.r - b.r) > 3 ? Math.PI : 0), rx: (r() - .5) * .05, rz: (r() - .5) * .05 }); more++; i-- } }
  return poles }
/** the line over the dry hills: known before the trees are planted, as nobody lets a tree grow into it */
export const LINE = R.DESERT && !R.TOWN ? strung(rng(77)) : []
/** how far a place is from the wires */
export const wireAt = (x, z) => { let m = 1e9; for (let i = 1; i < LINE.length; i++) { const a = LINE[i - 1], b = LINE[i], dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(a.x - x) > 130 || Math.abs(a.z - z) > 130) continue; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(a.x + dx * t - x, a.z + dz * t - z)) } return m }

export function makeRoadside(scene, cells, solid, all, plain = false, sheet, taken = () => false, trod = [], gate = () => false) {
  const r = rng(77), o = {}, M4 = new THREE.Matrix4()
  // ---- power line on the right, some way off the road
  const RU = R.PLACE.kind === 'russia'
  // in the district: not in the heating pipe, not in a playground, and no wire through a house
  const blocked = (x, z, last) => { let k = solid.some(q => Math.abs(q.x - x) < 4 && Math.hypot(q.x - x, q.z - z) < q.r + 1.1) || trod.some(q => Math.hypot(q.x - x, q.z - z) < q.r + .5) ? 2 : 0; if (taken(x, z, 2.8)) k += 40 /* a pole stood before the window of the kiosk */; else if (taken(x, z, 5)) k += 1.5; if (gate(R.project(x, z), 3.2)) k += 6 /* nor against the legs of the heating pipe */; if (last) for (let i = 1; i < 16; i++) if (taken(last.x + (x - last.x) * i / 16, last.z + (z - last.z) * i / 16, 1.6)) k += .5; return k }
  const poles = R.DESERT ? LINE : RU ? strung(r, blocked) : []
  const wood = new THREE.MeshLambertNodeMaterial(), grain = mx_noise_float(positionGeometry.mul(vec3(26, 1.4, 26))).mul(.5).add(.5)
  wood.colorNode = mix(vec3(.085, .062, .044), vec3(.21, .165, .125), grain).mul(mix(.6, 1, smoothstep(0, 1.6, positionGeometry.y))); wood.emissiveNode = RU ? vec3(.024, .022, .020) : wood.colorNode.mul(.62).add(vec3(.024, .023, .021)) /* light from the sky and the bright ground: in the shade of a hill the foot of a pole was cut off black */
  const glass = new THREE.MeshStandardNodeMaterial({ color: 0x56483c, roughness: .25 })
  const arm = new THREE.BoxGeometry(.10, .12, 2.5).translate(.14, TOP - .1, 0), brace = s => new THREE.BoxGeometry(.03, .04, 1.0).rotateX(-s * .72).translate(.17, TOP - .42, s * .42)
  const pg = mergeGeometries([new THREE.CylinderGeometry(.105, .155, TOP + 1.6, 9).translate(0, TOP / 2 - .3, 0), arm, brace(1), brace(-1)].map(g => g.index ? g.toNonIndexed() : g))
  const ig = mergeGeometries([-1.13, -.45, 1.13].map(z => new THREE.CylinderGeometry(.035, .05, .16, 7).translate(.14, TOP + .04, z)))
  const housed = (a, b) => Array.from({ length: 40 }, (_, k) => (k + .5) / 40).some(t => [-1.3, 0, 1.3].some(e => { const d = Math.hypot(b.x - a.x, b.z - a.z); return taken(a.x + (b.x - a.x) * t - (b.z - a.z) / d * e, a.z + (b.z - a.z) * t + (b.x - a.x) / d * e, .2) })), cut9 = (a, b) => !a || !b || b.s - a.s > POLE * 3.1 || housed(a, b)
  if (RU) { const bare = poles.filter((p, i) => cut9(poles[i - 1], p) && cut9(p, poles[i + 1])); for (const p of bare) poles.splice(poles.indexOf(p), 1) } /* a pole that no wire reaches from either side has nothing to hold */
  all.push(...cells(scene, poles.map(p => ({ ...p, s: 1 })), 240, [{ geo: pg, mat: wood }, { geo: ig, mat: glass, reach: 60 }], { reach: 520 }))
  for (const p of poles) solid.push({ x: p.x, z: p.z, r: .17, kind: 'tree', name: 'pole' })

  // wires hang between the poles. Like the grass they are lines that the shader widens to a pixel, and fades instead of flickering
  const wm = new THREE.MeshBasicNodeMaterial({ color: 0x16130f, transparent: true, depthWrite: false, side: THREE.DoubleSide }), at = attribute('w', 'vec2'), eye = cameraPosition.sub(positionLocal), px = length(eye).div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y)), half = max(at.y, px.mul(EDGE.one ? 1.1 : .62)) /* where every pixel is looked at once it must be a whole one, or the wire is dashed */
  wm.positionNode = positionLocal.add(normalize(cross(normalLocal, eye)).mul(half).mul(at.x)); wm.opacityNode = clamp(at.y.div(half).mul(1.5), .12, .9)
  const tip = (p, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M4.makeRotationFromEuler(new THREE.Euler(p.rx, p.r, p.rz, 'YXZ')).setPosition(p.x, p.y, p.z))
  const cable = [[.14, TOP + .13, -1.13, .009, 1.0], [.14, TOP + .13, -.45, .009, 1.1], [.14, TOP + .13, 1.13, .009, .95], [.16, TOP - 2.1, 0, .019, .75]]
  for (let c = 0; c < poles.length - 1; c += 6) {
    const P = [], N = [], W = [], I = []
    for (let i = c; i < Math.min(c + 6, poles.length - 1); i++) {
      const a = poles[i], b = poles[i + 1], low = !RU && Array.from({ length: 27 }, (_, k) => (k + 1) / 28).some(t => cable.some(([x, y, z, , sag]) => { const A = tip(a, x, y, z), B = tip(b, x, y, z), dip = sag * (A.distanceTo(B) / POLE) ** 2; return R.height(A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t) > A.y + (B.y - A.y) * t - dip * 4 * t * (1 - t) - .5 })) /* it would run through the hill */; if (low || b.s - a.s > POLE * 3.1 || RU && housed(a, b)) continue      /* no wire goes through a house: the line ends here and begins again behind it */
      for (const [x, y, z, w, sag] of cable) {
        const A = tip(a, x, y, z), B = tip(b, x, y, z), d = B.clone().sub(A), n = 14, v = P.length / 3, dip = sag * (d.length() / POLE) ** 2
        for (let k = 0; k <= n; k++) { const t = k / n, T = d.clone().setY(d.y - dip * 4 * (1 - 2 * t)).normalize(); for (const e of [-1, 1]) { P.push(A.x + d.x * t, A.y + d.y * t - dip * 4 * t * (1 - t), A.z + d.z * t); N.push(T.x, T.y, T.z); W.push(e, w) } if (k) { const q = v + k * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q) } }
      }
    }
    if (!P.length) continue
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('w', new THREE.Float32BufferAttribute(W, 2)); g.setIndex(I); g.computeBoundingSphere()
    const m = new THREE.Mesh(g, wm); m.static = true; m.matrixAutoUpdate = false; m.userData.reach = 260; scene.add(m); all.push(m)
  }

  // ---- signs before the sharp bends and chevrons around them, for both directions
  const face = new THREE.MeshStandardNodeMaterial({ roughness: .42 }), dirt = mx_noise_float(positionGeometry.mul(vec3(5, 2, 5))).mul(.5).add(.5)
  face.colorNode = texture(sheet, uv()).rgb.mul(mix(.62, 1, dirt)); const metal = new THREE.MeshStandardNodeMaterial({ color: 0x83847f, metalness: .7, roughness: .5 })
  const S = {}, put = (k, s, lat, toward, j = (r() - .5) * .12, tilt = (r() - .5) * .05) => { R.frame(s, o); const x = o.x - o.tz * lat, z = o.z + o.tx * lat; (S[k] ||= []).push({ x, z, y: R.height(x, z), r: Math.atan2(o.tx * toward, o.tz * toward) + j, rz: tilt, s: 1 }) }
  const EU = R.PLACE.signs === 'eu'; if (R.PLACE.signs) for (const b of BENDS) {
    const plate = Math.min(4, Math.max(0, Math.round(Math.sqrt(1.7 / Math.abs(b.c)) * 2.237 / 5) - 3)), right = b.c > 0, off = R.HALF + 2.3
    if (!EU) put(`${right ? 1 : 0}${plate}`, b.a - 62, off, -1); if (!EU) put(`${right ? 0 : 1}${plate}`, b.e + 62, -off, 1)
    const out = right ? -1 : 1, n = Math.max(3, Math.round((b.e - b.a + 16) / 11))
    for (let i = 0; i <= n; i++) { const s = b.a - 6 + (b.e - b.a + 16) * i / n, j = (r() - .5) * .12, t = (r() - .5) * .05; if (Math.abs(R.frame((s + R.N) % R.N, o).curv) < Math.abs(b.c) * .22) continue /* only where the road really bends: one stood beside a straight */; put(right ? 'c1' : 'c0', s, out * (R.HALF + 2.0), -1, j, t); put(right ? 'c0' : 'c1', s, out * (R.HALF + 2.0), 1, j, -t) }                 // two boards back to back on one post
  }
  for (const q of R.SAND) { put('s', q.s - q.l - 80, R.HALF + 2.3, -1); put('s', q.s + q.l + 80, -R.HALF - 2.3, 1) }
  const post = h => new THREE.BoxGeometry(.05, h, .05).translate(0, h / 2 - .1, 0), back = (g, t = .062) => { const b = g.clone().rotateY(Math.PI); b.translate(0, 0, t); return b }
  for (const k in S) {
    let f, h
    if (k[0] === 'c') { f = [board(.46, .61, 1.35, [512 + 128, 0, 0, 0])]; const U = f[0].attributes.uv; for (let i = 0; i < 4; i++) { const u = i % 2, v = i < 2 ? 1 : 0; U.setXY(i, (512 + (k === 'c1' ? u : 1 - u) * 240) / 1024, 1 - (256 - v * 256) / 512) } f[0].translate(0, 0, -.024); h = 1.12 /* two sheets of tin back to back on top of the post: with the post between them they were a wooden box */ }
    else if (k === 's') { f = [board(.80, .80, 2.05, [768, 0, 256, 256], Math.PI / 4)]; h = 2.6 }
    else { const p = +k[1]; f = [board(.76, .76, 2.35, [+k[0] * 256, 0, 256, 256], Math.PI / 4), board(.46, .46, 1.55, [p * 200, 256, 200, 200])]; h = 2.9 }
    const front = mergeGeometries(f), rear = mergeGeometries([...f.map(g => back(g, k[0] === 'c' ? .014 : .062)), post(h)].map(g => g.index ? g.toNonIndexed() : g))
    all.push(...cells(scene, S[k], 240, [{ geo: front, mat: face }, { geo: rear, mat: metal }], { reach: 230 }))
  }

  // ---- vultures: they soar in wide circles with the wings in a shallow V and hardly ever beat them
  const B = [], C = [], tri = (...p) => p.forEach(([x, y, z, c]) => { B.push(x, y, z); C.push(c, c, c) }), both = f => { f(1); f(-1) }
  both(s => {
    const a = [s * .06, .03, -.10, 0], b = [s * .06, .02, .16, .2], c = [s * .52, .12, -.17, 0], d = [s * .50, .11, .14, 1], e = [s * .80, .19, -.09, 0], f = [s * .78, .185, .10, 1]; tri(a, b, c); tri(b, d, c); tri(c, d, e); tri(d, f, e)
    for (let i = 0; i < 5; i++) { const z = -.09 + i * .042; tri([s * .79, .19, z, .3], [s * .79, .19, z + .036, .6], [s * (.99 - i * .025), .25 - i * .008, z + .02 + i * .022, .4]) }
    tri([0, .05, -.26, 0], [s * .075, .01, -.02, 0], [0, .055, .12, 0]); tri([0, -.07, -.05, 0], [s * .075, .01, -.02, 0], [0, .0, -.26, 0]); tri([0, -.07, -.05, 0], [0, .02, .20, 0], [s * .075, .01, -.02, 0]); tri([0, .02, .14, .1], [s * .035, .015, .16, .1], [s * .085, .01, .42, .3]); tri([0, .02, .14, .1], [s * .085, .01, .42, .3], [0, .012, .44, .3])
  })
  tri([-.028, .03, -.24, 2], [.028, .03, -.24, 2], [0, .01, -.34, 2])
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(B, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); bg.computeVertexNormals()
  const bm = new THREE.MeshLambertNodeMaterial({ side: THREE.DoubleSide }), k = attribute('color', 'vec3').x; bm.colorNode = mix(mix(vec3(.022, .017, .014), vec3(.11, .098, .088), clamp(k, 0, 1)), vec3(.30, .05, .04), smoothstep(1.2, 1.9, k))
  const flock = []; if (R.DESERT) for (let s = 150; s < R.N; s += 420) { R.frame(s, o); const n = 2 + (r() * 3 | 0), l = (r() - .5) * 90; for (let i = 0; i < n; i++) flock.push({ x: o.x - o.tz * l, z: o.z + o.tx * l, y: o.y + 30 + r() * 30, R: 16 + r() * 22, a: r() * 6.283, w: (8 + r() * 3) * (r() < .5 ? 1 : -1), p: r() * 9 }) }
  const birds = new THREE.InstancedMesh(bg, bm, flock.length || 1); birds.visible = flock.length > 0; birds.frustumCulled = false; birds.matrixAutoUpdate = false; scene.add(birds)
  const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), V = new THREE.Vector3(), V2 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1)
  // ---- loose stones on the shoulder and the edge of the tarmac, only around the camera: every metre of road owns a fixed row of slots
  const ROWS = 34, PER = 46, stone = new THREE.IcosahedronGeometry(1, plain ? 0 : 1), sp = stone.attributes.position, dent = rng(4), seen = new Map()
  for (let i = 0; i < sp.count; i++) { const key = [sp.getX(i), sp.getY(i), sp.getZ(i)].map(v => v.toFixed(3)).join(); if (!seen.has(key)) seen.set(key, .72 + dent() * .42); const k = seen.get(key); sp.setXYZ(i, sp.getX(i) * k, sp.getY(i) * k * .66, sp.getZ(i) * k * .84) } stone.computeVertexNormals()
  const sm = new THREE.MeshStandardNodeMaterial({ roughness: .95 }), tone = varying(hash(instanceIndex)), tone2 = varying(hash(instanceIndex.add(7919))); sm.colorNode = mix(mix(vec3(.30, .245, .175), vec3(.36, .345, .32), tone2), vec3(.22, .19, .155), smoothstep(.72, .95, tone)).mul(mx_noise_float(positionGeometry.mul(2.6)).mul(.35).add(.9)).mul(smoothstep(-.6, .5, positionGeometry.y).mul(.35).add(.65))
  const stones = new THREE.InstancedMesh(stone, sm, ROWS * PER), row = new Int32Array(ROWS).fill(-1), F = {}, zero = new THREE.Matrix4().makeScale(0, 0, 0); stones.frustumCulled = false; stones.receiveShadow = true; stones.matrixAutoUpdate = false; scene.add(stones); for (let i = 0; i < ROWS * PER; i++) stones.setMatrixAt(i, zero)
  const Es = new THREE.Euler(), lay = (eye, face) => {
    const pr = R.project(eye.x, eye.z), a = Math.floor(pr.s) - (Math.cos(face - Math.atan2(pr.f.tx, -pr.f.tz)) < 0 ? 26 : 8); let hit = false
    for (let k = 0; k < ROWS; k++) {
      const s = ((a + k) % R.N + R.N) % R.N, j = s % ROWS; if (row[j] === s) continue
      row[j] = s; hit = true; const q = rng(s * 131 + 7)
      for (let i = 0; i < PER; i++) {
        const ss = s + q(), sd = i & 1 ? 1 : -1, e = q() < .16 ? -.55 * q() * q() : q() * 1.9, l = sd * (R.frame(ss, F).half + .06 + e), z = .007 + q() ** 5 * .034 + (e > .3 ? q() * .006 : 0)
        const x = F.x - F.tz * l, y = R.height(x, F.z + F.tx * l, { s: F.s, lat: l, f: F }), w = F.z + F.tx * l; if (R.CITY || R.sand(ss, l) > .12) { stones.setMatrixAt(j * PER + i, zero); continue }
        stones.setMatrixAt(j * PER + i, M4.compose(V.set(x, y + z * .22, w), Q.setFromEuler(Es.set(q() * .8, q() * 6.283, q() * .8)), V2.set(z, z, z)))
      }
    }
    if (hit) stones.instanceMatrix.needsUpdate = true
  }
  return (t, eye, face = 0) => { lay(eye, face); flock.forEach((b, i) => {
    const rad = b.R + Math.sin(t * .11 + b.p) * 5, a = b.a + t * b.w / b.R, d = Math.sign(b.w)
    E.set(Math.sin(t * .23 + b.p) * .05, Math.atan2(Math.sin(a) * d, -Math.cos(a) * d), -d * .32 + Math.sin(t * .9 + b.p * 3) * .07)
    birds.setMatrixAt(i, M4.compose(V.set(b.x + Math.cos(a) * rad + Math.sin(t * .02 + b.p) * 20, b.y + Math.sin(t * .13 + b.p) * 5, b.z + Math.sin(a) * rad), Q.setFromEuler(E), one)); birds.instanceMatrix.needsUpdate = true
  }) }
}
