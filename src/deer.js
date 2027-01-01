// Reindeer. In Tromsø they walk about as they like: they graze by the road near the bridge and out of town, and when they cross, everybody waits.
// One mesh for all of them: every animal is a copy with its own place in the table of movements (tools/bake-deer.mjs).
import * as THREE from 'three/webgpu'
import { Fn, attribute, texture, normalLocal, normalView, normalMap, positionViewDirection, dot, vec2, vec3, vec4, ivec2, float, mix, step, smoothstep, floor, mod, normalize, uniform, varying, pow, exp2 } from 'three/tsl'
import * as R from './streets.js'
import { clamp, damp, get, rng, smooth, wrapAngle } from './util.js'
import { NIGHT, NEAR } from './sky.js'
import { SNOW } from './season.js'
import { REINDEER } from './settings.js'

/** 0 the grey winter coat, 1 the brown one of summer */
export const FUR = uniform(0)
const COW = .74, BULL = .87, CALF = .52, CALL = 340, LOSE = 430, STRIDE = 16

export function makeDeer(scene, load, lampAt, few) {
  const MOST = few ? 10 : 18, list = [], herds = []; let H = null, hoof = null, spots = null, day = 0
  // ---- the picture of one. Until the files are here it is a mesh of nothing, so that its program can be made with all the others
  const none = new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); none.needsUpdate = true
  const blank = new THREE.DataTexture(new Uint16Array(96 * 4), 96, 1, THREE.RGBAFormat, THREE.HalfFloatType); blank.needsUpdate = true
  const fur = texture(none, attribute('uv', 'vec2')), bones = texture(blank), D = k => attribute('d' + k, 'vec4'), kind = attribute('coatA', 'vec4').w.mul(255).add(.5).floor(), m = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
  m.positionNode = Fn(() => {
    const p = attribute('position', 'vec3'), n = attribute('normal', 'vec3'), b = attribute('bone', 'vec4').mul(255).add(.5).floor(), w = attribute('weight', 'vec4'), d0 = D(0), d1 = D(1), d2 = D(2), r0 = vec4(0).toVar(), r1 = vec4(0).toVar(), r2 = vec4(0).toVar()
    for (const c of ['x', 'y', 'z', 'w']) for (const [f, k] of [[d2.x, d1.w.oneMinus()], [d2.y, d1.w]]) { const q = w[c].mul(k), at = b[c].mul(3); r0.addAssign(bones.load(ivec2(at.toInt(), f.toInt())).mul(q)); r1.addAssign(bones.load(ivec2(at.add(1).toInt(), f.toInt())).mul(q)); r2.addAssign(bones.load(ivec2(at.add(2).toInt(), f.toInt())).mul(q)) }
    // antlers this one does not have shrink into its head
    const has = mod(floor(d2.z.div(exp2(kind.sub(2).max(0)))), 2).max(step(kind, 1.5)), q0 = vec4(mix(vec3(0, 1.34, .92), p, has), 1), q = vec3(dot(r0, q0), dot(r1, q0), dot(r2, q0)).mul(d0.w), s = vec3(dot(r0.xyz, n), dot(r1.xyz, n), dot(r2.xyz, n)), turn = v => vec3(v.z.mul(d1.x).sub(v.x.mul(d1.y)), v.y, v.x.mul(d1.x).add(v.z.mul(d1.y)).negate())
    normalLocal.assign(normalize(turn(s))); return turn(vec3(q.x, q.y.add(q.z.mul(d1.z)), q.z)).add(d0.xyz)
  })()
  const k = varying(kind), eye = step(k.sub(1).abs(), .5), hair = step(k, .5), look = varying(D(3)), c = pow(mix(varying(attribute('coatA', 'vec4')).rgb, varying(attribute('coatB', 'vec4')).rgb, FUR), vec3(2.2)), rim = dot(normalView, positionViewDirection).clamp(0, 1).oneMinus().pow(3)
  m.colorNode = c.mul(mix(float(1), fur.b.mul(2).pow(1.25), hair)).mul(look.y).mul(rim.mul(hair).mul(.55).add(1)); m.normalNode = normalMap(vec3(fur.rg, .95), vec2(.9)); m.roughnessNode = mix(float(.88), float(.10), eye)
  m.emissiveNode = m.colorNode.mul(vec3(1, .66, .37)).mul(look.x).mul(1.05).add(vec3(.10, .42, .85).mul(eye).mul(NIGHT).mul(dot(normalView, positionViewDirection).clamp(0, 1).pow(6)).mul(.5))
  const shell = (n, bone, coat) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', n.p); g.setAttribute('normal', n.n); g.setAttribute('uv', n.u); g.setAttribute('bone', new THREE.InterleavedBufferAttribute(bone, 4, 0, true)); g.setAttribute('weight', new THREE.InterleavedBufferAttribute(bone, 4, 4, true)); g.setAttribute('coatA', new THREE.InterleavedBufferAttribute(bone, 4, 8, true)); g.setAttribute('coatB', new THREE.InterleavedBufferAttribute(bone, 4, 12, true)); return g }
  const F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n), small = { p: F(9, 3), n: F(9, 3), u: F(6, 2) }, empty = new THREE.InterleavedBuffer(new Uint8Array(48), 16), parts = [0, 1].map(() => { const buf = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST * STRIDE), STRIDE); const dress = g => { for (let i = 0; i < 4; i++) g.setAttribute('d' + i, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)); g.instanceCount = 1; return g }, g = dress(shell(small, empty)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(3), 1)); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; o.castShadow = o.receiveShadow = true; o.layers.enable(NEAR); o.name = 'reindeer'; scene.add(o); return { o, buf, dress } })

  async function fetchAll() {
    const [b, pic] = await Promise.all([get('assets/deer.bin').then(r => r.arrayBuffer()), load('assets/deer.webp')]), n = new Uint32Array(b, 0, 1)[0], h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n; const take = (T, c) => { const a = new T(b, o, c); o += (a.byteLength + 3) & ~3; return a }, N = h.n
    const p0 = take(Uint16Array, N * 3), n0 = take(Int8Array, N * 4), u0 = take(Uint16Array, N * 2), at = take(Uint8Array, N * 4), w = take(Uint8Array, N * 4), ca = take(Uint8Array, N * 4), cb = take(Uint8Array, N * 4), near = take(Uint16Array, h.near), far = take(Uint16Array, h.far), rot = take(Int16Array, h.frames * h.bones * 4), pos = take(Uint16Array, h.frames * h.bones * 3)
    const P = F(N * 3, 3), Q = F(N * 3, 3), U = F(N * 2, 2), mix4 = new Uint8Array(N * 16); for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) { P.array[i * 3 + c] = h.mn[c] + p0[i * 3 + c] / 65535 * h.sc[c]; Q.array[i * 3 + c] = n0[i * 4 + c] / 127 } U.array[i * 2] = u0[i * 2] / 65535; U.array[i * 2 + 1] = u0[i * 2 + 1] / 65535; for (let c = 0; c < 4; c++) { mix4[i * 16 + c] = at[i * 4 + c]; mix4[i * 16 + 4 + c] = w[i * 4 + c]; mix4[i * 16 + 8 + c] = ca[i * 4 + c]; mix4[i * 16 + 12 + c] = cb[i * 4 + c] } }
    // the four hooves: the lowest corner of each leg, and where it is in every frame
    const low = [0, 1, 2, 3].map(q => { let b = -1; for (let i = 0; i < N; i++) { const x = P.array[i * 3], y = P.array[i * 3 + 1], z = P.array[i * 3 + 2]; if ((x > 0 ? 1 : 0) + (z > 0 ? 2 : 0) === q && y < .3 && (b < 0 || y < P.array[b * 3 + 1])) b = i } let k = 0; for (let c = 1; c < 4; c++) if (w[b * 4 + c] > w[b * 4 + k]) k = c; return { v: new THREE.Vector3(...P.array.subarray(b * 3, b * 3 + 3)), j: at[b * 4 + k] } }); const foot = new Float32Array(h.frames * 12), fv = new THREE.Vector3()
    // every frame holds for every bone how the skin moves with it: three rows of a matrix
    const W = h.bones * 3, T = new Uint16Array(W * h.frames * 4), half = THREE.DataUtils.toHalfFloat, M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); for (let f = 0; f < h.frames; f++) for (let j = 0; j < h.bones; j++) { const i = f * h.bones + j; q.set(rot[i * 4], rot[i * 4 + 1], rot[i * 4 + 2], rot[i * 4 + 3]).normalize(); v.set(-h.bone[j * 3], -h.bone[j * 3 + 1], -h.bone[j * 3 + 2]).applyQuaternion(q); for (let c = 0; c < 3; c++) v.setComponent(c, v.getComponent(c) + h.pn[c] + pos[i * 3 + c] / 65535 * h.ps[c]); M.compose(v, q, one); low.forEach((l, k) => { if (l.j === j) fv.copy(l.v).applyMatrix4(M).toArray(foot, f * 12 + k * 3) }); const e = M.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) T[((f * W + j * 3 + r) * 4) + c] = half(e[c * 4 + r]) }
    const table = new THREE.DataTexture(T, W, h.frames, THREE.RGBAFormat, THREE.HalfFloatType); table.needsUpdate = true; bones.value = table; pic.anisotropy = 4; fur.value = pic; const body = new THREE.InterleavedBuffer(mix4, 16)
    parts.forEach(({ o, dress }, i) => { const g = dress(shell({ p: P, n: Q, u: U }, body)); g.setIndex(new THREE.BufferAttribute(i ? far : near, 1)); o.geometry.dispose(); o.geometry = g }); hoof = foot; H = h
  }

  // ---- where they like to be: few houses, or the land at both ends of the bridge. The same places every time; whether anybody is there is another matter
  function places() {
    const homes = new Map(), C = 100, cell = (x, z) => Math.floor(x / C) + ',' + Math.floor(z / C); for (const l of R.HOUSES.values()) for (const h of l) { const k = cell(h.p[0], h.p[1]); homes.set(k, (homes.get(k) || 0) + 1) }
    const heads = []; for (const { a, b } of R.ROADS) for (let i = a + 1, s = a; i <= b; i++) if (R.LEVEL[i] !== R.LEVEL[i - 1] || i === b) { if (R.LEVEL[i - 1] > 0 && i - s > 90) heads.push([R.X[s], R.Z[s]], [R.X[i], R.Z[i]]); s = i }
    const r = rng(77), out = [], open = []; for (const { a, b } of R.ROADS) for (let s = a + 45; s < b - 45; s += 40) { if (R.KIND[s] > 6 || R.LEVEL[s - 30] || R.LEVEL[s] || R.LEVEL[s + 30] || R.Y[s] < 2 || Math.abs(R.CURV[s]) > .02 || R.crossing(s, 9)) continue; const x = R.X[s], z = R.Z[s]; let n = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) n += homes.get(cell(x + i * C, z + j * C)) || 0; const by = heads.some(q => Math.hypot(q[0] - x, q[1] - z) < 330); if (n <= (by ? 16 : 6)) open.push({ s, x, z, by, o: r() - (by ? .6 : 0) }) }
    open.sort((a, b) => a.o - b.o); for (const q of open) { if (out.some(o => Math.hypot(o.x - q.x, o.z - q.z) < (q.by && o.by ? 240 : 400))) continue; q.i = out.length; q.dice = r(); out.push(q) } return out
  }
  /** is there room for an animal? */
  const free = (x, z, all) => R.ground(x, z) > .8 && !all(x, z).some(o => !o.deer && Math.hypot(o.x - x, o.z - z) < o.r + .7) && !list.some(o => Math.hypot(o.x - x, o.z - z) < 1.5)
  function gather(q, all) {
    const r = rng(q.i * 131 + day * 17 + 5), f = R.frame(q.s), sd = r() < .5 ? -1 : 1, n = Math.min(MOST - list.length, 4 + Math.floor(r() * 5)), h = { q, sd, state: 'graze', t: 0, r, list: [], wish: r() < .72, x: q.x, z: q.z }
    for (let i = 0, k = 0; i < n && k < 60; k++) { const a = (r() - .5) * 20, l = sd * (R.WIDE[q.s] + 2.2 + r() * 9), x = f.x + f.tx * a - f.tz * l, z = f.z + f.tz * a + f.tx * l; if (Math.abs(R.ground(x, z) - f.y) > 4 || !free(x, z, all)) continue; const type = i === 0 && n > 5 ? 'bull' : i === n - 1 && n > 4 ? 'calf' : 'cow', summer = FUR.value > .4
      const d = { h, x, z, y: R.ground(x, z), a: r() * 6.283, v: 0, want: 0, type, size: { bull: BULL, cow: COW, calf: CALF }[type] * (.95 + r() * .1), horns: type === 'bull' ? summer ? 12 : 0 : type === 'calf' ? 0 : [3, 3, 1, 2, 3][r() * 5 | 0], shade: [1, .92, 1.1, 1.3, .8][r() * 5 | 0], clip: 'graze', idle: r() < .12 && type !== 'bull' ? 'lie' : r() < .8 ? 'graze' : 'stand', f: r() * 50, was: 0, fade: 1, t: r() * 9, goal: null, mood: '', slope: 0, wait: 0, cross: false, lamp: 0 }; d.clip = d.idle; d.f = r() * H.clips[d.clip].n; list.push(d); h.list.push(d); i++ }
    herds.push(h)
  }
  const play = (d, clip) => { if (d.clip === clip) return; d.was = H.clips[d.clip].at + Math.min(H.clips[d.clip].n - 1, Math.floor(d.f)); d.clip = clip; d.f = 0; d.fade = 0 }
  const flee = (d, x, z, far, v) => { if (d.clip === 'lie') { play(d, 'rise'); d.mood = 'rise' } const f = R.project(d.x, d.z).f, away = Math.atan2(d.x - x, -(d.z - z)), sd = Math.sign((d.x - f.x) * -f.tz + (d.z - f.z) * f.tx) || 1, off = Math.atan2(-f.tz * sd, -f.tx * sd), a = Math.atan2(Math.sin(away) + Math.sin(off) * .7, Math.cos(away) + Math.cos(off) * .7) + (d.h.r() - .5) * .7; d.goal = { x: d.x + Math.sin(a) * far, z: d.z - Math.cos(a) * far, v }; d.cross = false; d.wait = 0; if (d.mood !== 'hit' && d.mood !== 'rise') d.mood = 'flee' }

  /** is it on the road? Then it gets a place beside it */
  function offRoad(d) { const q = R.project(d.x, d.z), f = q.f, w = R.WIDE[clamp(Math.round(q.s), 0, R.N - 1)] + 1.4; if (Math.abs(q.lat) > w) return false; if (d.clip === 'lie') { play(d, 'rise'); d.mood = 'rise' } const l = (Math.sign(q.lat) || 1) * (w + 2 + d.h.r() * 3); d.goal = { x: f.x - f.tz * l, z: f.z + f.tx * l, v: 1 }; return true }

  /** me: where the rider is; all: what else stands there */
  function walk(dt, me, all, cars) {
    if (!REINDEER || !dt) return; if (!H) return; spots ||= places()
    for (let i = herds.length - 1; i >= 0; i--) { const h = herds[i]; if (Math.hypot(h.x - me.x, h.z - me.z) < LOSE) continue; for (const d of h.list) list.splice(list.indexOf(d), 1); h.q.on = false; herds.splice(i, 1) }
    if (herds.length < 2) for (const q of spots) if (!q.on && (q.dice * 7.13 + day * .377) % 1 < (q.by ? .75 : .55) && Math.hypot(q.x - me.x, q.z - me.z) < CALL && list.length < MOST - 3) { q.on = true; gather(q, all); break }
    for (const h of herds) {
      const away = Math.hypot(h.x - me.x, h.z - me.z); h.t += dt; if (h.state === 'graze' && h.wish && away < 125 && h.t > 1) { // time to go over
        h.state = 'cross'; h.t = 0; const f = R.frame(h.q.s), to = -h.sd; [...h.list].sort((a, b) => ((a.x - f.x) * -f.tz + (a.z - f.z) * f.tx) * h.sd - ((b.x - f.x) * -f.tz + (b.z - f.z) * f.tx) * h.sd).forEach((d, i) => { const g = R.project(d.x, d.z), al = (h.r() - .5) * 7, l = to * (R.WIDE[h.q.s] + 3 + h.r() * 7), w = g.f; let x = w.x + w.tx * al - w.tz * l, z = w.z + w.tz * al + w.tx * l; for (let k = 0; k < 6 && !free(x, z, all); k++) { x += (h.r() - .5) * 5; z += (h.r() - .5) * 5 } d.goal = { x, z, v: .8 + h.r() * .35 }; d.wait = i * (.7 + h.r() * 1.5); d.cross = true; d.rest = h.r() < .4 ? 3 + h.r() * 6 : 0; if (d.clip === 'lie') { play(d, 'rise'); d.mood = 'rise' } }) }
      if (h.state === 'cross' && !h.list.some(d => d.cross)) { h.state = 'over'; h.wish = false }
    }
    for (const d of list) {
      const h = d.h, dx = me.x - d.x, dz = me.z - d.z, far = Math.hypot(dx, dz), C = H.clips, fast = me.v > 1.2 && !me.down; d.t -= dt
      if (fast && d.mood !== 'hit' && d.mood !== 'flee' && far < clamp(1.6 + me.v * .55, 2.4, 7.5)) flee(d, me.x, me.z, me.v > 6 ? 15 : 7, me.v > 6 ? 5.2 : 2.6)
      for (const c of cars) if (c.on !== false && Math.abs(c.x - d.x) < 6 && Math.abs(c.z - d.z) < 6 && c.v > 1.5 && Math.hypot(c.x - d.x, c.z - d.z) < c.hl + 1 && d.mood !== 'flee') flee(d, c.x, c.z, 8, 4)
      let v = 0, a = d.a; if (d.mood === 'hit') { if (d.f >= C.hit.n - 1) { d.mood = ''; flee(d, me.x, me.z, 20, 5.6) } } else if (d.mood === 'rise') { if (d.f >= C.rise.n - 1) { d.mood = d.goal?.v > 2 ? 'flee' : ''; d.idle = 'graze' } }
      else if (d.goal) { d.wait -= dt; if (d.wait <= 0) { const at = d.via || d.goal, gx = at.x - d.x, gz = at.z - d.z, l = Math.hypot(gx, gz); a = Math.atan2(gx, -gz); v = d.goal.v; if (d.rest && Math.abs(R.project(d.x, d.z).lat) < .9) { d.wait = d.rest; d.rest = 0; d.idle = h.r() < .5 ? 'graze' : 'stand' } if (d.via && (l < .8 || (d.stuck || 0) > 3)) { d.via = null; d.stuck = 0 } else if (l < .7 || (d.stuck || 0) > 6) { d.via = null; d.goal = null; d.cross = false; d.stuck = 0; if (d.mood === 'flee') { d.mood = ''; d.idle = 'stand'; d.t = 3 + h.r() * 4 } else d.idle = 'graze' } } }
      else if ((d.look = (d.look || 0) - dt) < 0 && (d.look = 1.5, h.state !== 'cross') && offRoad(d)) { }      // nobody stays on the road for good
      else if (d.t < 0) { d.t = 5 + h.r() * 11; if (d.idle !== 'lie') { if (h.r() < .45) { const q = h.r() * 6.283, x = d.x + Math.sin(q) * 2.5, z = d.z - Math.cos(q) * 2.5; if (free(x, z, all) && (h.state === 'cross' || Math.abs(R.project(x, z).lat) > R.WIDE[h.q.s] + 2.2)) d.goal = { x, z, v: .55 } } d.idle = h.r() < .78 ? 'graze' : 'stand' } }
      if (!v && far < 16 && fast && d.idle === 'graze' && d.clip === 'graze' && h.r() < dt * .8) { d.idle = 'stand'; d.t = 4 }
      // the others and what stands about: slower behind one, and a step to the side
      let px = 0, pz = 0; if (v || d.v > .1) { const fx = Math.sin(d.a), fz = -Math.cos(d.a); for (const o of list) if (o !== d) { const ox = o.x - d.x, oz = o.z - d.z, l = Math.hypot(ox, oz); if (l > 2) continue; const ah = (ox * fx + oz * fz) / (l || 1), k = 1 - l / 2; if (ah > .5 && l < 1.8 && d.mood !== 'flee') v = Math.min(v, Math.max(.0, o.v * .9)); px -= ox / (l || 1) * k; pz -= oz / (l || 1) * k } for (const o of all(d.x, d.z)) { if (o.deer) continue; const ox = d.x - o.x, oz = d.z - o.z, l = Math.hypot(ox, oz) || 1, k = o.r + .5 - l; if (k > 0) { px += ox / l * k * 4; pz += oz / l * k * 4 } } for (const c of cars) { if (c.on === false || Math.abs(c.x - d.x) > 7 || Math.abs(c.z - d.z) > 7) continue; const sn = Math.sin(c.h), cs = Math.cos(c.h), ox = d.x - c.x, oz = d.z - c.z, f = ox * sn - oz * cs, l = ox * cs + oz * sn, a = c.hw + .75 - Math.abs(l), b = c.hl + .9 - Math.abs(f); if (a > 0 && b > 0) { const k = a < b ? Math.sign(l) * a * 5 : 0, e = a < b ? 0 : Math.sign(f) * b * 5; px += cs * k + sn * e; pz += sn * k - cs * e; if (d.goal && !d.via) { const gx = d.goal.x - c.x, gz = d.goal.z - c.z, gl = gx * cs + gz * sn, gf = gx * sn - gz * cs, end = (f + gf * .3 > -.5 ? 1 : -1) * (c.hl + 1.3); if (gl * l < 0 && Math.abs(f) < c.hl + .6) d.via = { x: c.x + sn * end + cs * Math.sign(l) * (c.hw + .5), z: c.z - cs * end + sn * Math.sign(l) * (c.hw + .5) } } } }
        if (d.goal && d.wait <= 0) d.stuck = d.v < .12 ? (d.stuck || 0) + dt : 0 }
      const turn = wrapAngle(a - d.a), slow = d.mood === 'flee' ? 3.6 : 1.5; d.a += clamp(turn * 2.4, -slow, slow) * dt * (v || d.v > .1 ? 1 : 0); d.v = damp(d.v, v * clamp(1.25 - Math.abs(turn) * .55, .25, 1), d.mood === 'flee' ? 3 : 2, dt); if (d.v < .03 && !v) d.v = 0
      d.x += (Math.sin(d.a) * d.v + px * .5) * dt; d.z += (-Math.cos(d.a) * d.v + pz * .5) * dt; const fx = Math.sin(d.a), fz = -Math.cos(d.a), L = d.size * .6, y0 = R.ground(d.x - fx * L, d.z - fz * L), y1 = R.ground(d.x + fx * L, d.z + fz * L); if ((d.feel = (d.feel || 0) - dt) < 0) { d.feel = .25; d.deep = SNOW.value > .3 && Math.abs(R.project(d.x, d.z).lat) > R.WIDE[h.q.s] + .6 ? .045 * SNOW.value : 0 } d.sink = damp(d.sink ?? d.deep, d.deep, 4, dt); d.y = (y0 + y1) / 2 - .01 - d.sink; d.slope = (y1 - y0) / (2 * L)
      // what the legs do follows from how fast it goes
      if (d.mood !== 'hit' && d.mood !== 'rise') { const u = d.v / d.size; play(d, d.v < .06 ? d.idle : u < C.slow.pace * 1.25 ? 'slow' : u < C.walk.pace * 1.7 ? 'walk' : u < C.trot.pace * 1.5 ? 'trot' : 'run') }
      const c = C[d.clip], rate = c.pace && !c.once ? clamp(d.v / d.size / c.pace, .35, 1.9) : 1; d.f += dt * c.n / c.len * rate; if (c.once) d.f = Math.min(d.f, c.n); else d.f %= c.n; d.fade = Math.min(1, d.fade + dt / .32); d.lamp = lampAt(d.x, d.z)
    }
  }
  /** a few copies of the numbers for the card: close ones with every hair, the others simpler. all: while loading both are in the picture, too small to see, so that their programs are ready before the first herd */
  let only = null      // looking back at a fall: just these
  function show(eye, all) {
    if (all) { for (const { o } of parts) { o.visible = true; o.geometry.instanceCount = 1 } return } if (!H) return; const n = [0, 0], cut = few ? 15 : 28; for (const d of only || list) { const far = Math.hypot(d.x - eye.x, d.z - eye.z); if (far > 300) continue; const i = far > cut ? 1 : 0, A = parts[i].buf.array, o = n[i]++ * STRIDE, c = H.clips[d.clip], f = Math.floor(d.f), last = c.once ? c.n : c.n - 1, a = c.at + Math.min(last, f), b = c.at + (c.once ? Math.min(last, f + 1) : (f + 1) % c.n)
      A[o] = d.x; A[o + 1] = d.y; A[o + 2] = d.z; A[o + 3] = d.size; A[o + 4] = Math.sin(d.a); A[o + 5] = Math.cos(d.a); A[o + 6] = d.slope; if (d.fade < 1) { A[o + 7] = smooth(0, 1, d.fade); A[o + 8] = d.was; A[o + 9] = a } else { A[o + 7] = d.f - f; A[o + 8] = a; A[o + 9] = b } A[o + 10] = d.horns; A[o + 11] = 0; A[o + 12] = d.lamp; A[o + 13] = d.shade }
    parts.forEach((p, i) => { p.o.visible = n[i] > 0; if (n[i]) { p.o.geometry.instanceCount = n[i]; p.buf.clearUpdateRanges(); p.buf.addUpdateRange(0, n[i] * STRIDE); p.buf.needsUpdate = true } })
  }
  /** the dark under them: a soft one below the body, a small one round every hoof that is down */
  function prints(eye, to) {
    if (!H) return; for (const d of only || list) { const far = Math.hypot(d.x - eye.x, d.z - eye.z); if (far > 85) continue; const s = Math.sin(d.a), k = Math.cos(d.a), z = d.size, c = H.clips[d.clip], f = (d.fade < 1 ? d.was : c.at + Math.min(c.n - 1, Math.floor(d.f))) * 12, lies = d.clip === 'lie' ? 1 : 0; to.put(d.x, d.y, d.z, d.a, .12 * z + lies * .14, .44 * z, .40 * z, .66 + lies * .16); if (far < 45 && !lies) for (let i = 0; i < 4; i++) { const x = hoof[f + i * 3], y = hoof[f + i * 3 + 1], q = hoof[f + i * 3 + 2]; to.put(d.x + (q * s - x * k) * z, d.y, d.z - (x * s + q * k) * z, d.a, .045 * z, .07 * z, .19 * z, .92 * (1 - smooth(.03, .24, y))) } }
  }
  /** what a wheel, a body or a car runs into */
  function near(x, z, out) { for (const d of list) if (Math.abs(d.x - x) < 9 && Math.abs(d.z - z) < 9) { const s = d.size, fx = Math.sin(d.a) * s, fz = -Math.cos(d.a) * s; for (const k of [-.55, 0, .5]) out.push({ x: d.x + fx * k, z: d.z + fz * k, r: .29 * s, lo: d.y - .5, hi: d.y + 1.25 * s, kind: 'tree', what: 'reindeer', deer: d }) } return out }
  /** touched at v metres a second: it stumbles and runs, or it only walks away */
  function touched(d, v, x, z) { if (d.mood === 'hit') return; if (v > 3.5) { play(d, 'hit'); d.mood = 'hit'; d.v = 0; d.goal = null; d.cross = false } else flee(d, x, z, 6, 2.4) }
  if (REINDEER) fetchAll().catch(e => console.warn('No reindeer today: ' + e.message))
  return { list, herds, meshes: parts.map(p => p.o), walk, show, prints, near, touched, get ready() { return !!H }, get spots() { return spots ||= places() }, clear() { for (const h of herds) h.q.on = false; herds.length = list.length = 0 }, set day(v) { day = v }, set only(v) { only = v }, call(q, all) { q.on = true; gather(q, all); return herds.at(-1) } }
}
