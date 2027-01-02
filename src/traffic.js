// Cars: who made the models and under which licence is in docs/credits.md; tools/bake-cars.mjs packs them. One material for all of them. The drivers keep their lane, slow down for bends, warn you with lights and horn, and brake.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry as ng, normalViewGeometry, normalView, normalMap, positionViewDirection, positionWorld, cameraPosition, attribute, texture, uniform, uv, vec2, vec3, float, int, mix, smoothstep, step, dot, length, luminance, saturate, varying, mx_noise_float } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as R from './road.js'
import { clamp, damp, glide, rng, get } from './util.js'
import { sunDir } from './sky.js'
import { KINDS } from './carkinds.js'
import { crackGlass, dentPaint } from './smash.js'

const TOWN = R.TOWN ? await import('./towndrive.js') : null
// who drives where: every kind of car with the paints it comes in (0: painted by its picture) and its age. Age -1: no rust, washed now and then; 0 is polished, 1 has stood in the salt air for forty years: faded on top, rust along the sills and seams, dust in the glass
const DESERT = { lt80: [.35, 0x4a0a10, 0x1c3527], cadillac: [.2, 0], rancher50: [.45, 0x3d5a60, 0x5c0c0c], tesla3: [-1, 0xe8e9ea, 0x101216], beetle63: [.4, 0], suburban: [.35, 0], p911: [.05, 0x1b1d20, 0xc9c4b6], niva: [.8, 0], saratoga: [.25, 0], cybertruck: [-1, 0], cv2: [.3, 0], canyon75: [.4, 0x16233f, 0xc89a2a], toyoace: [.4, 0], logan04: [.5, 0] }
const WARSAW = { ex30: [-1, 0x8d9488, 0x5b6f7d], dacia1300: [-1, 0], ceed: [-1, 0x16305c, 0xd9dadb], impala67: [-1, 0], corolla80: [-1, 0], m4: [-1, 0x2a2d31, 0x14407a], tacoma: [-1, 0x6b2a1a, 0x59615a], duster: [-1, 0x9a4a16, 0x3a4148], sl300: [-1, 0x9da3a6, 0x5c0c0c], toyoace: [-1, 0], mustang65: [-1, 0x16305c, 0xb9b4aa], gclass: [-1, 0x08090a], c8: [-1, 0xb06a08, 0x8a0f12], suburban: [-1, 0], roush: [-1, 0x7a0f12, 0x1b1d20] }
const TROMSO = { tesla3: [-1, 0xe8e9ea, 0x101216, 0x26364f], golf2: [-1, 0x7a1512, 0xd9dadb, 0x24432f], v60: [-1, 0x12304a, 0x3a4148], ioniq5: [-1, 0xb9b4aa, 0x232f35], corolla14: [-1, 0xd9dadb, 0x5b6f7d], e30: [-1, 0], w212: [-1, 0x9da3a6, 0x0c0d0f], ex30: [-1, 0x8d9488, 0x5b6f7d], logan16: [-1, 0], e34: [-1, 0x10241c, 0x3a0d10], duster: [-1, 0x9a4a16, 0x3a4148], ceed: [-1, 0x16305c, 0xd9dadb], e46: [-1, 0], gclass: [-1, 0x08090a], m4: [-1, 0x2a2d31], logan04: [-1, 0], crownvic: [-1, 0x1c2a3f, 0xb9b4aa], p911: [-1, 0x5c0c0c], rx7: [-1, 0xa88a10, 0x7a0f12], r34: [-1, 0x1a3f8a, 0x9da3a6] }
const RUSSIA = { niva: [.8, 0], dacia1300: [.7, 0], logan04: [.6, 0], toyoace: [.7, 0], e34: [.5, 0x10241c, 0x3a0d10], golf2: [.7, 0x7a1512, 0x24432f], corolla80: [.7, 0], e30: [.6, 0], cv2: [.7, 0], beetle63: [.6, 0], duster: [.4, 0x3a4148] }
const LIST = { poland: WARSAW, town: TROMSO, russia: RUSSIA }[R.PLACE.kind] || DESERT, NAMES = Object.keys(LIST)
/** the kinds on the road this time. Only these are loaded, another handful on every visit: a phone could not keep them all. ?cars=niva,p911 asks for some */
let PICK = NAMES.slice(0, 7)
const choose = n => { const q = globalThis.location ? new URLSearchParams(location.search) : new Map(), want = (q.get('cars') || '').split(',').filter(k => KINDS[k]); if (want.length) return want; if (q.has?.('manual') || q.has?.('bench')) return NAMES.slice(0, n); const l = NAMES.slice(), o = []; while (o.length < n && l.length) o.push(l.splice(Math.random() * l.length | 0, 1)[0]); return o }
const fleet = i => { const kind = PICK[i % PICK.length], [age, ...paints] = LIST[kind] || [-1, 0x8d9488], n = Math.floor(i / PICK.length) + i; return [kind, paints[n % paints.length], age] }

// ---------------------------------------------------------------- models
let GEO, SKINS
/** small: a phone gets fewer kinds of cars, pictures of half the size and no bump map */
export async function loadCars(small = false) {
  if (!R.PLACE.cars) return
  PICK = choose(small ? 5 : 7); const base = 'assets/car/', { MeshoptDecoder: D } = await import('three/addons/libs/meshopt_decoder.module.js'), D1 = small ? 512 : 1024, M1 = small ? 256 : 512, N1 = 512
  const pic = async (n, size) => { const r = await get(base + n + '.webp'), b = await createImageBitmap(await r.blob(), { colorSpaceConversion: 'none' }), c = new OffscreenCanvas(size, size).getContext('2d', { willReadFrequently: true }); c.imageSmoothingEnabled = b.width >= size; c.imageSmoothingQuality = 'high'; c.drawImage(b, 0, 0, size, size); b.close(); return c.getImageData(0, 0, size, size).data }
  const cars = await Promise.all(PICK.map(async k => { const b = new Uint8Array(await (await get(base + k + '.bin')).arrayBuffer()), n = new Uint32Array(b.buffer, 0, 1)[0]; return { k, b, o: 4 + n, H: JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) } }))
  // one stack of pictures for all cars, so they share one material: the number plates, the body of every car that has a picture, second pictures, plain colours
  const own = cars.filter(c => c.H.pics.includes('x')), rest = cars.filter(c => c.H.pics.includes('y')), layers = [{ plates: { poland: 'plates-pl', town: 'plates-no', russia: 'plates-ru' }[R.PLACE.kind] || 'plates-us' }, ...own.map(c => ({ pic: c.k + '_x', bump: c.H.bumps.includes('x') })), ...rest.map(c => ({ pic: c.k + '_y' })), { plain: true }], at = (k, id) => layers.findIndex(l => l.pic === k + '_' + id) + 1
  // plain colours: 16 x 16 fields, the same colour only once
  const FIELDS = [], seen = new Map(), field = f => { const id = f.map(v => Math.round(v * 40)).join(); let i = seen.get(id); if (i === undefined) { i = Math.min(255, FIELDS.length); seen.set(id, i); if (FIELDS.length < 256) FIELDS.push(f) } return i }; for (const c of cars) c.fields = c.H.fields.map(field)
  const s8 = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055), plain = (size, kind) => { const d = new Uint8Array(size * size * 4), w = size / 16; for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const f = FIELDS[(y / w | 0) * 16 + (x / w | 0)] || [0, 0, 0, 1, 0], p = (y * size + x) * 4; if (kind === '_d') { d[p] = s8(f[0]); d[p + 1] = s8(f[1]); d[p + 2] = s8(f[2]) } else { d[p + 1] = f[3] * 255; d[p + 2] = f[4] * 255 } d[p + 3] = 255 } return d }
  const stack = async (kind, size, list) => { const one = size * size * 4, d = new Uint8Array(one * list.length); await Promise.all(list.map(async (l, i) => { const n = kind === '_d' ? l.plates || l.pic : kind === '_m' || l.bump ? l.pic : null; if (l.plain) d.set(plain(size, kind), i * one); else if (n) d.set(await pic(l.plates && n || n + kind, size), i * one); else for (let p = i * one, e = p + one; p < e; p += 4) { if (kind === '_n') d[p] = d[p + 1] = 128; else d[p + 1] = 60; d[p + 2] = kind === '_n' ? 255 : 0; d[p + 3] = 255 } })); const t = new THREE.DataArrayTexture(d, size, size, list.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; if (kind === '_d') t.colorSpace = THREE.SRGBColorSpace; t.onUpdate = () => { t.image.data = null }; t.needsUpdate = true; return t }     // once the card has them, our own copy can go
  const [d, m, nm] = await Promise.all([stack('_d', D1, layers), stack('_m', M1, layers), !small && own.some(c => c.H.bumps.includes('x')) ? stack('_n', N1, layers.slice(1, 1 + own.length)) : null, D.ready]); SKINS = { d, m, n: nm, first: 1, own: own.length }
  /** one set of corners, three lists of triangles: near, from 45 m, from 130 m */
  const geo = ({ k, b, o, fields }) => { const map = [0, 1, at(k, 'x'), at(k, 'y'), layers.length]; return h => {
    const V = new Uint8Array(h.n * 20), v = new DataView(V.buffer), I = new Uint32Array(h.t[0] + h.t[1] + h.t[2]), P = new Float32Array(h.n * 3), N = new Float32Array(h.n * 3), U = new Float32Array(h.n * 2), K = new Float32Array(h.n * 3); D.decodeVertexBuffer(V, h.n, 20, b.subarray(o + h.v[0], o + h.v[0] + h.v[1])); D.decodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4, b.subarray(o + h.i[0], o + h.i[0] + h.i[1]))
    for (let i = 0; i < h.n; i++) { const a = i * 20; for (let c = 0; c < 3; c++) { P[i * 3 + c] = h.mn[c] + v.getUint16(a + c * 2, true) / 65535 * h.sc[c]; N[i * 3 + c] = v.getInt8(a + 8 + c) / 127; K[i * 3 + c] = V[a + 16 + c] / (c === 2 ? 255 : 1) } for (let c = 0; c < 2; c++) U[i * 2 + c] = h.ua[c] + v.getUint16(a + 12 + c * 2, true) / 65535 * h.us[c]; if (V[a + 16] === 4) { const f = fields[Math.min(7, U[i * 2] * 8 | 0) + 8 * Math.min(7, U[i * 2 + 1] * 8 | 0)] || 0; U[i * 2] = (f % 16 + .5) / 16; U[i * 2 + 1] = ((f >> 4) + .5) / 16 } K[i * 3] = map[V[a + 16]] }
    const A = { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3), uv: new THREE.BufferAttribute(U, 2), part: new THREE.BufferAttribute(K, 3) }; let at = 0
    return h.t.map(t => { const g = new THREE.BufferGeometry(); for (const k in A) g.setAttribute(k, A[k]); const i = I.slice(at, at += t); g.setIndex(new THREE.BufferAttribute(h.n < 65536 ? Uint16Array.from(i) : i, 1)); return g })
  } }
  GEO = {}; for (const q of cars) { const c = q.H, g = geo(q); GEO[q.k] = { body: g(c.body), glass: g(c.glass), wheel: c.wheel.map(g), hubs: c.hubs } }
}

// ---------------------------------------------------------------- one material for bodies and wheels, one for glass. Colour and brake light come from the car itself
const own = (v, k) => uniform(v).onObjectUpdate(({ object }) => object.userData[k])
let skin
function skins() {
  if (skin) return skin
  const part = varying(attribute('part', 'vec3')), layer = part.x.add(.5).floor(), glow = part.y.add(.5).floor(), open = part.z, isPaint = float(1).sub(step(.5, layer)), slot = int(layer.sub(1).max(0)), is = n => float(1).sub(step(.5, glow.sub(n).abs()))
  const real = step(SKINS.first + .5, layer).mul(float(1).sub(step(SKINS.first + SKINS.own + .5, layer))), shell = isPaint.add(real), tyre = own(0, 'tyre'), raw = own(0, 'age'), age = raw.max(0), body = float(1).sub(step(4.5, glow))      // real: a body with a picture of its own
  const pic0 = texture(SKINS.d, uv()).depth(slot).rgb, mr = texture(SKINS.m, uv()).depth(slot).rgb, brake = own(0, 'brake'), lamp = own(0, 'lamp'), beam = own(0, 'beam'), hazard = own(0, 'hazard'), low = mix(float(.10), float(1), step(own(0, 'inner'), pg.x.abs())), color = own(new THREE.Color(), 'color'), pic = mix(pic0, color, mr.r.mul(real))             // the second picture says in red where the colour of the car goes
  const m = new THREE.MeshPhysicalNodeMaterial({ clearcoatRoughness: .035 }); m.specularIntensity = .5
  // forty years by the sea: the sun bleaches roof and bonnet, rust starts where water stands (sills, arches, seams) and eats outward, dust sticks to the lower half
  const patch = mx_noise_float(pg.mul(vec3(2.6, 3.4, 2.6))).mul(.5).add(.5).toVar(), fine = mx_noise_float(pg.mul(19)).mul(.5).add(.5).toVar(), up = smoothstep(.35, .95, ng.y)
  const wet = smoothstep(.62, .22, pg.y).mul(.62).add(smoothstep(.62, .20, open).mul(.42)).add(up.mul(.10)), eat = wet.add(patch.sub(.5).mul(.75)).add(fine.sub(.5).mul(.42)).add(raw.mul(.62)).sub(.98).toVar(), rust = smoothstep(0, .07, eat).mul(isPaint).toVar(), blister = smoothstep(-.09, 0, eat).mul(isPaint).mul(float(1).sub(rust))
  const bleach = age.mul(up.mul(.75).add(.15)).mul(patch.mul(.6).add(.5)).mul(isPaint), faded = mix(color, mix(vec3(luminance(color)), vec3(.62, .58, .52), .22).mul(1.25), bleach.mul(.55)), sheet = mix(mix(faded, vec3(.24, .11, .045), blister.mul(.55)), mix(vec3(.045, .017, .008), vec3(.26, .095, .032), fine.mul(.75).add(patch.mul(.25))), rust)
  const grime = smoothstep(.95, .10, pg.y.add(patch.sub(.5).mul(.35))).mul(age.mul(.36).add(.12)).add(smoothstep(.6, 1, ng.y).mul(patch).mul(age.mul(.14).add(.02))), dust = mix(grime.mul(mix(float(1), float(.35), real)), float(.12), tyre).mul(body).toVar()
  const some = mix(mix(own(new THREE.Color(), 'skin'), own(new THREE.Color(), 'shirt'), step(5.5, glow)), vec3(.018, .014, .012), step(6.5, glow))
  m.colorNode = mix(mix(some, mix(pic, sheet, isPaint), body), vec3(.29, .235, .175), dust).mul(mix(float(.22), float(1), smoothstep(.08, .5, open)))     // gaps and corners stay dark, in the sun too
  m.roughnessNode = mix(mix(mix(float(.7), mr.g, body), mix(float(.42).add(bleach.mul(.25)), float(.93), rust), isPaint), float(.9), dust).max(.06); m.metalnessNode = mix(mr.b.mul(body), 0, isPaint).mul(float(1).sub(dust.mul(1.5)).max(0))
  m.clearcoatNode = mix(real.mul(smoothstep(.62, .34, mr.g)).mul(.8), float(1).sub(bleach.mul(.6)), isPaint).mul(float(1).sub(rust.max(blister))).mul(float(1).sub(dust.mul(1.7)).max(0)).mul(shell); m.clearcoatRoughnessNode = float(.035).add(bleach.mul(.22)); m.aoNode = open
  m.emissiveNode = vec3(1, .84, .62).mul(is(1)).mul(pic.r.min(.3).mul(.5).add(.09)).mul(lamp.mul(low).mul(55).add(beam.mul(130))).add(vec3(1, .035, .012).mul(is(2)).mul(saturate(pic.r.sub(pic.b).mul(5))).mul(pic.r.mul(6).add(.3)).mul(brake.mul(8).add(lamp.mul(.9)))).add(vec3(1, .30, .02).mul(is(4)).mul(hazard).mul(5))
  dentPaint(m, shell, SKINS.n ? mix(normalViewGeometry, normalMap(texture(SKINS.n, uv()).depth(int(layer.sub(SKINS.first + 1).clamp(0, SKINS.own - 1)))), real) : normalViewGeometry)
  // glass: what it mirrors is added in full, what is behind it is dimmed. Dust on it is thin from the side and lights up when you look through it toward the sun; the wipers keep two arcs clear
  const g = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, roughness: .03, metalness: 0, side: THREE.FrontSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), lens = step(.5, glow), edge = float(1).sub(saturate(dot(normalView, positionViewDirection))).pow(4)
  const wipe = x => { const p = vec2(pg.x.sub(x), pg.y.sub(own(0, 'belt').sub(.02)).mul(1.45)), l = length(p).add(fine.sub(.5).mul(.012)); return smoothstep(.12, .15, l).mul(smoothstep(.52, .49, l)) }, clear = wipe(-.42).max(wipe(.16)).mul(step(ng.z, -.2)), film = patch.mul(.45).add(fine.mul(.2)).add(smoothstep(.42, 0, pg.y.sub(own(0, 'belt'))).mul(.4)).mul(age.mul(.85).add(.15)).mul(float(1).sub(clear.mul(.86))).mul(float(1).sub(lens)).toVar()
  const toSun = saturate(dot(positionWorld.sub(cameraPosition).normalize(), sunDir)), through = toSun.pow(6).mul(.35).add(toSun.pow(40).mul(1.6))
  g.colorNode = mix(mix(vec3(.004, .006, .006), vec3(.30, .25, .19).mul(.55), film), pic.mul(.7), lens); g.opacityNode = mix(mix(float(.46), float(.95), edge).add(film.mul(.38)).min(.97), saturate(luminance(pic).mul(1.2).add(.25)), lens); g.roughnessNode = float(.03).add(film.mul(.10))
  g.emissiveNode = vec3(1, .84, .62).mul(is(1)).mul(lamp.mul(low).mul(4).add(beam.mul(40))).add(vec3(1, .035, .012).mul(is(2)).mul(pic.r.mul(4).add(.15)).mul(brake.mul(3).add(lamp.mul(.35)))).add(vec3(1, .62, .32).mul(film.mul(1.1).add(.05)).mul(through).mul(float(1).sub(lens)))
  crackGlass(g, lens)
  // the dark under a car, where neither sun nor sky gets in
  const u = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), q = uv().sub(.5).abs().mul(2); u.opacityNode = smoothstep(1, .62, q.x).mul(smoothstep(1, .80, q.y)).mul(.78); u.fog = false
  return skin = { m, g, u, flat: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2) }
}

const z4 = () => new THREE.Vector4(0, 0, 0, 0), clean = c => { c.hurt = false; c.smashT = undefined; c.smash = c.dents = null; for (const k of ['c0', 'c1', 'c2', 'd0', 'd1']) c.look[k].set(0, 0, 0, 0) }
/** seeded, so every lap meets the same traffic */
export class Traffic {
  constructor(scene, n = 7) {
    const r = this.r = rng(42)
    this.cars = Array.from({ length: n }, (_, i) => {
      const [kind, paint, age] = fleet(i), K = KINDS[kind], o = new THREE.Group(), sprung = new THREE.Group(), wheels = [], look = { color: new THREE.Color(paint), brake: 0, lamp: i % 3 ? 1 : 0, beam: 0, hazard: 0, inner: K.inner, belt: K.belt, age, tyre: 0, c0: z4(), c1: z4(), c2: z4(), d0: z4(), d1: z4(), skin: new THREE.Color([0xa58a7b, 0x684a3c, 0x937563][i % 3]), shirt: new THREE.Color([0x2f3d4c, 0x8a8578, 0x5a2a22, 0x39433a][i % 4]) }, brake = { get value() { return look.brake }, set value(v) { look.brake = v } }; o.add(sprung)
      if (GEO) {
        const G = GEO[kind], { m, g, u, flat } = skins(), under = new THREE.Mesh(flat, u), body = new THREE.Mesh(G.body[0], m), glass = new THREE.Mesh(G.glass[0], g); body.userData = glass.userData = look; body.castShadow = body.receiveShadow = true; glass.renderOrder = 2; sprung.add(body, glass); under.scale.set(K.hw * 2 + .34, 1, K.hl * 2 + .2); under.position.y = .012; under.renderOrder = 1; o.add(under)
        const tread = { ...look, tyre: 1, d0: z4(), d1: z4() }; for (const [a, z] of G.hubs.z.entries()) for (const s of [-1, 1]) { const w = new THREE.Mesh(G.wheel[s < 0 ? 0 : 1][0], m); w.userData = tread; w.castShadow = w.receiveShadow = true; w.rotation.order = 'YXZ'; w.position.set(s * G.hubs.x[a], K.wr, z); o.add(w); wheels.push(w) }
      }
      let far = 0; const detail = d => { const n = d > (far > 1 ? 118 : 130) ? 2 : d > (far > 0 ? 38 : 45) ? 1 : 0; if (n === far || !GEO) return; far = n; const G = GEO[kind]; sprung.children[0].geometry = G.body[n]; sprung.children[1].geometry = G.glass[n]; wheels.forEach((w, i) => { w.geometry = G.wheel[i % 2][n] }) }
      scene.add(o); return { i, o, look, detail, up: 0, sprung, wheels, brake, kind, K, hw: K.hw, hl: K.hl, hh: K.hh, dir: i % 5 < 2 ? 1 : -1, s: 0, lat: 0, v: 14, base: (i % 5 < 2 ? 12 : 17) + r() * 4, nerve: .55 + .5 * ((i * .618) % 1), seen: 0, lock: 0, dodge: 0, dodgeV: 0, light: 0, blow: 0, spin: 0, dive: 0, horn: 0, x: 0, y: 0, z: 0, h: 0, vx: 0, vz: 0 }
    })
  }
  clean(c) { clean(c) }
  /** again: the rider gets up after a fall; in a town only what stands in his way goes, me says where he is */
  reset(s, again, me0 = R.frame(s)) { if (!again) this.r = rng(42); if (TOWN) { if (again) { for (const c of this.cars) if (c.hurt || Math.hypot(c.x - me0.x, c.z - me0.z) < 16) { clean(c); if (!TOWN.spawn(c, me0, this.cars, this.r)) { c.x = c.z = 1e7; c.o.visible = false } else this.place(c, 0) } return } const f = R.frame(s), me = { x: f.x, z: f.z, heading: Math.atan2(f.tx, -f.tz) }; for (const c of this.cars) c.on = false; for (const c of this.cars) { clean(c); if (TOWN.spawn(c, me, this.cars, this.r, 40)) this.place(c, 0); else c.x = c.z = 1e7 } return } let a = 90, b = 60; for (const c of this.cars) { if (c.dir > 0) { c.s = s + a; a += 260 + this.r() * 120 } else { c.s = s + b; b += 120 + this.r() * 140 } c.s = (c.s % R.N + R.N) % R.N; c.v = this.pace(c); c.seen = c.lock = c.dodge = c.dodgeV = c.light = c.blow = 0; clean(c); this.place(c, 0) } }
  place(c, dt) {
    const f = R.frame(c.s), lat = c.lat = TOWN ? TOWN.side(c) : c.dir * (R.LANE * 1.02 - .32 * (1 + Math.sin(c.s * .021 + c.i * 2.4)) + c.dodge);   // real drivers wander toward the middle line
    c.x = f.x - f.tz * lat; c.z = f.z + f.tx * lat; c.y = f.y + f.bank * lat; c.up = f.grade * c.dir; c.h = Math.atan2(f.tx, -f.tz) + (c.dir < 0 ? Math.PI : 0); const yaw = c.v > 1 ? Math.atan(c.dodgeV / c.v) : 0; c.h += yaw; if (TOWN && c.off > 0) { const k = c.off * c.off * (3 - 2 * c.off); c.x += c.ox * k; c.z += c.oz * k; c.h += c.oh * k } c.vx = Math.sin(c.h) * c.v; c.vz = -Math.cos(c.h) * c.v; c.g = c.up
    if (c.wheels.length < 4) { c.g = c.up; c.o.position.set(c.x, c.y, c.z); c.o.rotation.set(Math.atan(c.up), -c.h, 0, 'YXZ') } else { // the road under each wheel carries the car; what is left over is taken up by that wheel's own spring
      const sn = Math.sin(c.h), cs = Math.cos(c.h), W = c.wheels, y = W.map(w => { const x = c.x + cs * w.position.x - sn * w.position.z, z = c.z + sn * w.position.x + cs * w.position.z; return R.height(x, z, R.project(x, z, c.s)) }), a = W[0].position.z, b = W[2].position.z, x0 = Math.abs(W[0].position.x), x1 = Math.abs(W[2].position.x)
      const p = ((y[2] + y[3]) - (y[0] + y[1])) / 2 / (b - a), l = ((y[1] - y[0]) / x0 + (y[3] - y[2]) / x1) / 4, y0 = (y[0] + y[1] + y[2] + y[3]) / 4 - p * (a + b) / 2; c.y = y0; c.g = c.up = -p
      c.o.position.set(c.x, y0, c.z); c.o.rotation.set(-Math.atan(p), -c.h, Math.atan(l), 'YXZ'); W.forEach((w, i) => { w.position.y = c.K.wr + clamp(y[i] - y0 - p * w.position.z - l * w.position.x, -.12, .12) })
    } c.lean = damp(c.lean || 0, clamp(f.curv * c.v * c.v * .012 * c.dir, -.055, .055), 3, dt || .016); c.sprung.rotation.set(-c.dive, 0, c.lean); c.spin -= c.v * dt / c.K.wr * (1 - c.lock); c.wheels.forEach((w, i) => { w.rotation.x = c.spin; if (i < 2) w.rotation.y = -f.curv * c.dir * 2.7 - clamp(yaw * 1.6, -.3, .3) })
  }
  /** slows before the bend, not in it: 3.6 m/s2 to the side, 1.8 m/s2 on the way there */
  pace(c) { let v = c.base; for (let d = 0; d < 72; d += 6) { const k = Math.abs(R.CURV[Math.floor(c.s + d * c.dir + R.N) % R.N]); if (k > .004) v = Math.min(v, Math.sqrt(3.6 / k + 3.6 * Math.max(0, d - 6))); if (R.sandy(c.s + d * c.dir)) v = Math.min(v, Math.sqrt(190 + 3.6 * Math.max(0, d - 6))) } return v }
  /** a free piece of road out of sight, for a car that comes back into play */
  spot(c, me) {
    const e = R.frame(me.s), f = {}; for (let k = 0; k < 16; k++) {
      const at = (me.s + 420 + this.r() * 260) % R.N; if (this.cars.some(q => { const d = Math.abs(q.s - at); return q !== c && q.dir === c.dir && Math.min(d, R.N - d) < 45 })) continue
      R.frame(at, f); if (k < 12 && Math.hypot(f.x - e.x, f.z - e.z) < 640) { let hid = false; for (let u = .06; u < 1 && !hid; u += .06) hid = R.height(e.x + (f.x - e.x) * u, e.z + (f.z - e.z) * u) > e.y + 2 + (f.y - e.y - .8) * u; if (!hid) continue }
      c.s = at; c.v = this.pace(c); c.seen = c.dodge = c.dodgeV = c.lock = 0; clean(c); return
    }
  }
  /** riders: rides to avoid; crashed: brake to a stop near s */
  step(dt, me, others, crashed) {
    this.near?.(me.x, me.z); if (TOWN) return TOWN.drive(this, dt, me)
    const riders = [me, ...others]; for (const r of riders) { const w = r.latWas ?? r.lat; r.latWas = r.lat; r.latV = dt ? damp(r.latV || 0, clamp((r.lat - w) / dt, -6, 6), 8, dt) : 0 }
    for (const c of this.cars) {
      let want = this.pace(c), ttc = 99, squeeze = 0
      const home = c.lat - c.dir * c.dodge; for (const r of riders) {
        let d = (r.s - c.s) * c.dir; if (d > R.N / 2) d -= R.N; if (d < -R.N / 2) d += R.N; if (d < -8 || d > 220) continue
        if (c.dir > 0 || crashed) { if (d > 0 && d < 45 && Math.abs(r.lat - c.lat) < 1.9) { const rv = c.dir > 0 && !r.crash ? r.v : 0; want = Math.min(want, rv + clamp((d - c.hl - 2.5) * .5, -4, 20)) } else if (c.dir > 0 && d < 3 && r.v > c.v + 2) squeeze = .35; continue }     // makes room for a rider who passes
        const t = Math.max(0, d - c.hl) / Math.max(4, c.v + r.v), at = r.lat + clamp(r.latV * Math.min(t, .8), -1.6, 1.6); if (d > 0 && Math.min(Math.abs(at - home), Math.abs(r.lat - home)) < c.hw + .55) ttc = Math.min(ttc, t)
      }
      // a rider in this lane: first unsure, then high beams, horn, brakes, and at last the edge of the road
      const alarm = ttc < 5.5; c.seen = alarm ? c.seen + dt : Math.max(0, Math.min(c.seen, c.nerve + .4) - dt); const awake = c.seen - c.nerve, near = ttc < 2 || c.seen % .95 < .55 && c.seen % .275 < .17
      c.light = damp(c.light, alarm && awake > 0 && near ? 1 : 0, alarm && near ? 16 : 11, dt)                                      // a halogen thread needs 0.14 s to heat up
      c.blow = awake > .8 && ttc < 2.9 || c.blow > 0 && c.blow < .45 ? c.blow + dt : c.blow >= .45 && alarm ? c.blow : 0           // a short honk at least, held while you stay there
      const panic = awake > .3 && ttc < 1.1 || c.hurt; if (panic) want = 0; else if (awake > .3 && alarm) want = Math.min(want, c.base * .85)
      glide(c, 'dodge', c.hurt ? c.dodge : panic && c.i % 7 !== 3 ? .55 : squeeze, panic ? 3.6 : 1.3, dt)
      for (const q of this.cars) if (q !== c && q.dir === c.dir) { let d = (q.s - c.s) * c.dir; if (d < -R.N / 2) d += R.N; if (d > 0 && d < 60) want = Math.min(want, q.v + (d - c.hl - q.hl - 4 - c.v * .8) * .35) }
      want = Math.max(0, want); const b = want < c.v - 1; c.brake.value = damp(c.brake.value, b ? 1 : 0, 12, dt); c.lock = damp(c.lock, panic && c.v > 1 ? 1 : 0, 9, dt)
      const dv = clamp((want - c.v) * (panic ? 30 : 1.5), -(3.2 + 4.6 * c.lock), 2.2) * dt; c.v += dv; c.dive = damp(c.dive, dt ? clamp(-dv / dt * .0035, -.008, .028) : 0, 5, dt); c.s = (c.s + c.v * c.dir * dt + R.N) % R.N
      let d = c.s - me.s; if (d < -R.N / 2) d += R.N; if (d > R.N / 2) d -= R.N                                   // bring far cars back into play, out of sight
      if (d < -220 || d > 760) this.spot(c, me)
      c.look.beam = c.light * c.light; c.still = c.hurt && c.v < .5 ? (c.still || 0) + dt : 0; c.look.hazard = damp(c.look.hazard, c.still > .8 && c.still % .72 < .38 ? 1 : 0, 16, dt); if (c.still && c.K.inner) c.brake.value = Math.max(c.brake.value, .3)
      c.o.visible = Math.abs(d) < 620; this.place(c, dt); c.detail(Math.abs(d))
    }
  }
  /** first car that touches the ride */
  hit(r) { for (const c of this.cars) { const dx = r.x - c.x, dz = r.z - c.z; if (dx * dx + dz * dz > 16) continue; const s = Math.sin(c.h), k = Math.cos(c.h), lx = dx * k + dz * s, lz = -dx * s + dz * k; if (Math.abs(lx) < c.hw + .26 && lz < c.hl + .28 && -lz < c.hl + .28 + (c.K.nose || 0)) return c } return null }
  /** the same for a town: n of them, always at the nearest houses. yards(x, z, far) tells where */
  home(scene, n, yards) {
    if (!GEO) return; this.park(scene, Array.from({ length: n }, () => ({ x: 1e7, y: 0, z: 1e7, r: 0 }))); const all = this.parked, show = this.near, PAINT = [0x8c9196, 0x1b1d20, 0xd8d8d4, 0x5c0c0c, 0x16233f, 0x3d5a60, 0x6b6f72].map(c => new THREE.Color(c)); let ox = 1e9, oz = 1e9, late = 0
    this.near = (x, z) => {
      if (Math.hypot(x - ox, z - oz) > 5 || late++ > 90) { late = 0; ox = x; oz = z; const l = yards(x, z, 165).slice(0, n), key = s => s[0] + ',' + s[1], want = new Map(l.map(s => [key(s), s])), free = []; for (const c of all) want.has(c.at) ? want.delete(c.at) : free.push(c)
        for (const c of free) { const s = want.values().next().value; if (!s) { c.at = null; c.x = c.z = 1e7; continue } const k = key(s); want.delete(k); c.at = k; c.kind = PICK[Math.floor(s[3] * 9973) % PICK.length]; const K = KINDS[c.kind]; c.G = GEO[c.kind]; c.n = -1; c.x = s[0]; c.z = s[1]
          const fx = Math.sin(s[2]), fz = Math.cos(s[2]), h = (a, b) => R.height(c.x + fx * a + fz * b, c.z + fz * a - fx * b), u = K.hl * .6, w = K.hw * .8, up = (h(u, w) + h(u, -w) - h(-u, w) - h(-u, -w)) / 4 / u, side = (h(u, w) + h(-u, w) - h(u, -w) - h(-u, -w)) / 4 / w; c.o.position.set(c.x, (h(u, w) + h(u, -w) + h(-u, w) + h(-u, -w)) / 4 + .01, c.z); c.o.rotation.set(-Math.atan(up), s[2], Math.atan(side), 'YXZ')
          const k9 = c.body.userData; k9.color.copy(PAINT[Math.floor(s[3] * 7919) % PAINT.length]); k9.inner = K.inner; k9.belt = K.belt; c.o.children[0].scale.set(K.hw * 2 + .34, 1, K.hl * 2 + .2); c.o.updateMatrixWorld(true) } }
      show(x, z) }
  }
  /** cars that only stand there: no drivers' tricks, one mesh for all four wheels, drawn only when you are close */
  park(scene, spots) {
    if (!GEO || !spots.length) return; const { m, g, u, flat } = skins(), PAINT = [0x8c9196, 0x1b1d20, 0xd8d8d4, 0x5c0c0c, 0x16233f, 0x3d5a60, 0x6b6f72], tyres = {}
    const four = (kind, n) => tyres[kind + n] ||= (() => { const H = GEO[kind].hubs, l = []; for (const [a, z] of H.z.entries()) for (const s of [-1, 1]) l.push(GEO[kind].wheel[s < 0 ? 0 : 1][n].clone().toNonIndexed().translate(s * H.x[a], KINDS[kind].wr, z)); return mergeGeometries(l) })()
    this.parked = spots.map((p, i) => { const kind = PICK[i * 3 % PICK.length], K = KINDS[kind], G = GEO[kind], o = new THREE.Group(), look = { color: new THREE.Color(PAINT[i * 5 % PAINT.length]), brake: 0, lamp: 0, beam: 0, hazard: 0, inner: K.inner, belt: K.belt, age: LIST === DESERT ? .15 + (i * .37 % 1) * .45 : -1, tyre: 0, c0: z4(), c1: z4(), c2: z4(), d0: z4(), d1: z4(), skin: new THREE.Color(0x14110f), shirt: new THREE.Color(0x14110f) }
      const body = new THREE.Mesh(G.body[1], m), glass = new THREE.Mesh(G.glass[1], g), feet = new THREE.Mesh(four(kind, 1), m), under = new THREE.Mesh(flat, u); body.userData = glass.userData = look; feet.userData = { ...look, tyre: 1, d0: z4(), d1: z4() }; body.castShadow = body.receiveShadow = feet.receiveShadow = true; glass.renderOrder = 2; under.scale.set(K.hw * 2 + .34, 1, K.hl * 2 + .2); under.position.y = .015; under.renderOrder = 1
      o.add(under, body, glass, feet); o.position.set(p.x, p.y, p.z); o.rotation.y = p.r; o.visible = false; scene.add(o); return { x: p.x, z: p.z, o, body, glass, feet, G, kind, n: 1 } })
    this.near = (x, z) => { for (const c of this.parked) { const d = Math.hypot(c.x - x, c.z - z); c.o.visible = d < 170; const n = d > 60 ? 2 : d > 14 ? 1 : 0; if (d < 170 && n !== c.n) { c.n = n; c.body.geometry = c.G.body[n]; c.glass.geometry = c.G.glass[n]; c.feet.geometry = four(c.kind, n) } } }
  }
}
