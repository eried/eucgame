// What people have built along the newer tracks: a race circuit, the edge of Warsaw, a lake shore. All shapes are made here, no files.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, float, floor, fract, hash, instanceIndex, length, max, mix, mx_noise_float, normalGeometry, positionGeometry, positionWorld, smoothstep, step, texture, uv, varying, vec2, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as R from './road.js'
import { BENDS } from './roadside.js'
import { lap } from './racepaint.js'
import { rng } from './util.js'

const KIND = R.PLACE.kind, TOWN = [2330, 3660]            // the blocks of flats stand along this part of the Polish road
/** stretches with a tree every few metres on both sides [from, to] */
export const AVENUE = KIND === 'poland' ? [[150, 760], [1230, 1540], [1660, 2010]] : []

const plan = [], B = (kind, s, side, off, w, d, o = {}) => { // a building beside the road, its front turned to it
  const f = R.frame(s), l = side * (R.HALF + off + d / 2), x = f.x - f.tz * l, z = f.z + f.tx * l, r = Math.atan2(f.tz * side, -f.tx * side)
  const c = Math.cos(r), n = Math.sin(r), spots = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]].map(([a, b]) => [x + c * a * w / 2 + n * b * d / 2, z - n * a * w / 2 + c * b * d / 2])
  if (spots.some(p => Math.abs(R.project(...p).lat) < R.HALF + Math.min(off, 5) - .2)) return           // it would stand on another part of the road
  if (plan.some(q => Math.hypot(q.x - x, q.z - z) < (Math.max(w, d) + Math.max(q.w, q.d)) / 2)) return
  const y = Math.min(...spots.map(p => R.height(...p))); if (y < R.WATER + .5) return
  plan.push({ kind, x, z, y, r, w, d, s: 1, ...o })
}
if (KIND === 'poland') {
  const q = rng(21); for (let s = TOWN[0]; s < TOWN[1]; s += 24) for (const side of [-1, 1]) { if (Math.abs(R.frame(s).curv) > .004) continue; const k = q(); k < .30 ? B('tower', s, side, 13 + q() * 8, 22, 13) : k < .85 ? B('slab', s, side, 11 + q() * 6, 52, 11.5) : B('shop', s, side, 8, 16, 9) }
  for (let s = TOWN[0]; s < TOWN[1]; s += 60) for (const side of [-1, 1]) B(q() < .6 ? 'tower' : 'slab', s, side, 62 + q() * 30, q() < .6 ? 22 : 52, 13)                    // a second row behind
  for (let s = 780; s < 2300; s += 47) for (const side of [-1, 1]) if (q() < .42) B('house', s, side, 9 + q() * 9, 11, 9)
}
if (KIND === 'circuit') { for (let s = 40; s < 330; s += 58) B('stand', s + 20, 1, 9, 52, 13); for (let s = 20; s < 330; s += 64) B('pits', s + 26, -1, 10, 62, 13); for (const b of BENDS) if (b.e - b.a < 70) B('stand', (b.a + b.e) / 2, b.c > 0 ? -1 : 1, 24, 52, 13) }
/** true where a building stands, with room m around it: nothing grows there */
export const taken = (x, z, m = 0) => plan.some(p => { const dx = x - p.x, dz = z - p.z, c = Math.cos(p.r), n = Math.sin(p.r); return Math.abs(dx * c - dz * n) < p.w / 2 + m && Math.abs(dx * n + dz * c) < p.d / 2 + m })

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed()
const join = l => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }))
const std = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness, metalness })

/** a wall with windows, worked out from the place on the wall: bay and storey in metres, glass share of the bay */
function facade({ bay = 3.1, storey = 2.8, wide = .52, tall = .5, sill = .32, tones, ground = 0 }) {
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, n = abs(normalGeometry), side = step(.5, n.x), wall = step(n.y, .5), u = mix(p.x, p.z, side).add(400), v = p.y.sub(ground), own = varying(hash(instanceIndex.add(17)))
  const a = fract(u.div(bay)), b = fract(v.div(storey)), cell = floor(u.div(bay)).add(floor(v.div(storey)).mul(37)).add(own.mul(911)), px = length(positionWorld.sub(cameraPosition)).mul(.0012).add(.004)
  const slot = (t, mid, half, w) => smoothstep(half.add ? half.add(w) : float(half).add(w), float(half).sub(w), abs(t.sub(mid))), on = step(0, v).mul(wall)
  const glass = slot(a, .5, wide / 2, px.div(bay)).mul(slot(b, sill + tall / 2, tall / 2, px.div(storey))).mul(on), frame = slot(a, .5, wide / 2 + .03, px.div(bay)).mul(slot(b, sill + tall / 2, tall / 2 + .03, px.div(storey))).mul(on).sub(glass).max(0), cross = smoothstep(float(.012).add(px.div(bay)), .006, abs(a.sub(.5))).mul(glass)
  const seam = max(smoothstep(px.add(.02).div(storey), 0, abs(b.sub(.02))), smoothstep(px.add(.02).div(bay), 0, abs(a.sub(.01)))).mul(on).mul(.16), rnd = hash(cell), lace = step(.45, rnd)
  const c = tones.map(t => new THREE.Color(t)), T = i => vec3(c[i].r, c[i].g, c[i].b), stripe = step(.62, hash(floor(u.div(bay * 3)).add(own.mul(57)))), paint = mix(mix(T(0), T(1), step(.5, own)), T(2), stripe), dirt = mx_noise_float(vec3(u.mul(.35), v.mul(.09), own.mul(9))).mul(.5).add(.5), streak = mx_noise_float(vec3(u.mul(2.4), v.mul(.16), 4)).mul(.5).add(.5)
  const plaster = paint.mul(mix(.80, 1.06, dirt)).mul(mix(.90, 1, streak)).mul(float(1).sub(seam)).mul(mix(.72, 1, smoothstep(0, 1.6, p.y)))
  const pane = mix(vec3(.030, .036, .042), vec3(.34, .32, .28), lace.mul(smoothstep(sill, sill + tall, b).mul(.6).add(.25)).mul(hash(cell.add(3))))
  m.colorNode = mix(mix(mix(plaster, vec3(.66, .65, .62), frame), pane, glass), vec3(.62, .61, .58), cross); m.roughnessNode = mix(float(.88), float(.12), glass.mul(cross.oneMinus())); m.emissiveNode = m.colorNode.mul(vec3(.055, .068, .085)); return m
}

/** words on a board, drawn once */
function sheet(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }
const sign = (words, bg, ink, size = 150, w = 1024, h = 256) => { const m = std(0xffffff, .5); m.colorNode = texture(sheet(w, h, (g) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `800 ${size}px Roboto, Arial, sans-serif`; g.fillText(words, w / 2, h / 2 + 6, w - 50) }), uv()).rgb.mul(.86); return m }

export function makeSetting(scene, cells, solid, all) {
  if (KIND === 'desert') return
  const r = rng(5), by = k => plan.filter(p => p.kind === k).map(p => ({ ...p, y: p.y - .25 })), put = (list, parts, o) => { if (list.length) all.push(...cells(scene, list, 260, parts, o)) }
  const spot = (s, l, turn = 0) => { const f = R.frame(s), x = f.x - f.tz * l, z = f.z + f.tx * l; return { x, z, y: R.height(x, z), r: Math.atan2(f.tz * Math.sign(l || 1), -f.tx * Math.sign(l || 1)) + turn, s: 1 } }     // +z looks at the road
  const facing = (s, l, way) => { const f = R.frame(s); return { ...spot(s, l), r: Math.atan2(f.tx * way, f.tz * way) } }, grey = std(0x8d8f8e, .55, .6), dark = std(0x2b2c2d, .8), concrete = std(0x8f8b83, .93)
  const wallOf = p => { const n = Math.ceil(p.w / 1.6), c = Math.cos(p.r), q = Math.sin(p.r); for (let i = 0; i <= n; i++) { const a = (i / n - .5) * p.w, b = p.d / 2 - .8; solid.push({ x: p.x + c * a + q * b, z: p.z - q * a + c * b, r: .9, kind: 'tree' }) } }; plan.forEach(wallOf)

  if (KIND === 'poland') {
    const balcony = (w, storeys, d, step0) => { const l = []; for (let x = -w / 2 + step0 * 1.5; x < w / 2 - 2; x += step0 * 3) for (let k = 1; k < storeys; k++) { const y = k * 2.8 + .1; l.push(box(3.0, .14, 1.15, x, y, d / 2 + .57), box(3.0, .92, .06, x, y + .14, d / 2 + 1.12), box(.06, .92, 1.1, x - 1.47, y + .14, d / 2 + .57), box(.06, .92, 1.1, x + 1.47, y + .14, d / 2 + .57)) } return join(l) }
    const flats = facade({ tones: [0xc9bfa6, 0xbfc4c0, 0xb88f62] }), rails = std(0xa9a69c, .8), roof = std(0x4c4a47, .95)
    put(by('tower'), [{ geo: join([box(22, 31, 13)]), mat: flats }, { geo: balcony(22, 11, 13, 3.1), mat: rails, reach: 420 }, { geo: join([box(22.5, .7, 13.5, 0, 31), box(6, 2.6, 5, 2, 31.6), box(.12, 5, .12, -5, 31.6)]), mat: roof }], { reach: 1500 })
    put(by('slab'), [{ geo: join([box(52, 14.2, 11.5)]), mat: flats }, { geo: balcony(52, 5, 11.5, 3.1), mat: rails, reach: 420 }, { geo: join([box(52.5, .6, 12, 0, 14.2), ...[-17, 0, 17].map(x => box(2.2, 1.3, 1.4, x, 14.8)), ...[-19, -6, 7, 20].map(x => box(2.6, .2, 1.7, x, 2.55, 6.5))]), mat: roof }], { reach: 1500 })
    const gable = (w, d, y, h) => { const s = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, h)]); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(0, y, 0) }, tiles = std(0x7a3a28, .9), c = positionGeometry; tiles.colorNode = mix(vec3(.17, .062, .038), vec3(.30, .12, .075), mx_noise_float(c.mul(vec3(1.3, 3, 3))).mul(.5).add(.5)).mul(mix(.72, 1, smoothstep(.05, .25, fract(c.y.mul(3.2)))))
    put(by('house'), [{ geo: join([box(11, 5.6, 9)]), mat: facade({ bay: 3.6, storey: 2.8, wide: .36, tall: .46, tones: [0xd8cfb8, 0xcfc9c0, 0xd2b98a] }) }, { geo: join([gable(11.9, 10.2, 5.5, 4.3), box(.7, 2.4, .7, 3, 8)]), mat: tiles }], { reach: 700 })
    put(by('shop'), [{ geo: join([box(16, 4.2, 9)]), mat: facade({ bay: 4, storey: 4.2, wide: .82, tall: .58, sill: .12, tones: [0xb9b4a8, 0xa8b0ac, 0x9c5a3c] }) }, { geo: join([box(16.8, .5, 10.6, 0, 4.2, .6)]), mat: roof }], { reach: 700 }); put(by('shop').map(p => ({ ...p })), [{ geo: new THREE.PlaneGeometry(6.4, .9).translate(0, 3.65, 4.56), mat: sign('SKLEP', '#a3161c', '#f5f1e6', 170, 1024, 144) }], { reach: 300 })
    // street lamps in town
    const lamps = []; for (let s = TOWN[0]; s < TOWN[1]; s += 34) for (const side of [-1, 1]) if ((s / 34 | 0) % 2 === (side > 0 ? 1 : 0)) { const p = spot(s, side * (R.HALF + 2.3)); lamps.push(p); solid.push({ x: p.x, z: p.z, r: .12, kind: 'tree' }) }
    put(lamps, [{ geo: join([new THREE.CylinderGeometry(.055, .10, 8.4, 8).translate(0, 4.2, 0), new THREE.CylinderGeometry(.035, .045, 1.9, 6).rotateX(Math.PI / 2 - .14).translate(0, 8.45, .9), box(.24, .10, .62, 0, 8.5, 1.95)]), mat: grey }], { reach: 480 })
    // the town sign: white on green, with the outline of a town as in Poland
    const T = [facing(TOWN[0] - 60, R.HALF + 2.6, -1), facing(TOWN[1] - 20, -R.HALF - 2.6, 1)]; put(T, [{ geo: new THREE.PlaneGeometry(2.3, .75).translate(0, 2.05, .035), mat: sign('Warszawa', '#0b6b3a', '#f4f4ee', 170, 1024, 334) }, { geo: join([box(.06, 2.4, .06, -.8), box(.06, 2.4, .06, .8), box(2.3, .75, .03, 0, 1.68)]), mat: grey }], { reach: 300 }); for (const p of T) solid.push({ x: p.x, z: p.z, r: .5, kind: 'tree' })
    // the Palace of Culture, 237 m high, seen over the roofs
    const stone = facade({ bay: 3.4, storey: 3.9, wide: .40, tall: .62, sill: .2, tones: [0xb6aa92, 0xb6aa92, 0xaea188] }), P = [box(118, 34, 84), box(58, 62, 58), box(42, 140, 42), box(34, 162, 34), box(24, 178, 24), box(14, 190, 14)]; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push(box(12, 48, 12, a * 53, 0, b * 36), box(6, 58, 6, a * 53, 0, b * 36), box(9, 150, 9, a * 18.5, 0, b * 18.5))
    const x = -440, z = -418, far = { x, z, y: R.height(x, z) - 1.5, r: Math.PI / 2, s: .7 }; put([far], [{ geo: join(P), mat: stone }, { geo: join([new THREE.ConeGeometry(5, 26, 8).translate(0, 203, 0), new THREE.CylinderGeometry(.5, 1.2, 26, 6).translate(0, 224, 0)]), mat: grey }], { reach: 4000 })
  }

  if (KIND === 'circuit') {
    // grandstands: concrete steps, seats, a roof on steel posts, people
    const steps = [], seats = [], n = 12; for (let i = 0; i < n; i++) { const y = 1.1 + i * .45, z = 5.4 - i * .85; steps.push(box(52, y, .86, 0, 0, z)); seats.push(box(51, .07, .36, 0, y + .36, z - .1), box(51, .34, .05, 0, y + .43, z - .28)) }
    const S = by('stand'), blue = std(0x1c4f8a, .6); put(S, [{ geo: join(steps), mat: concrete }, { geo: join(seats), mat: blue, reach: 260 }, { geo: join([box(53, .28, 13.6, 0, 10.6, -.2), box(53, .8, .12, 0, 10.2, 6.6), ...[-25, -12.5, 0, 12.5, 25].flatMap(x => [box(.3, 10.6, .3, x, 0, -5.8), box(.2, .4, 12, x, 10.2, 0)]), box(52, 10.4, .15, 0, 0, -6.2)]), mat: std(0xb7bab9, .6, .3) }], { reach: 1200 })
    const crowd = []; for (const p of S) for (let i = 0; i < n; i++) for (let a = -25; a < 25; a += .62) { if (r() > .55) continue; const z = 5.3 - i * .85, x = a + r() * .2, c = Math.cos(p.r), q = Math.sin(p.r); crowd.push({ x: p.x + c * x + q * z, z: p.z - q * x + c * z, y: p.y + 1.5 + i * .45, r: p.r + (r() - .5) * .7, s: .92 + r() * .14 }) }
    const cloth = new THREE.MeshLambertNodeMaterial(), h = varying(hash(instanceIndex.add(5))), h2 = varying(hash(instanceIndex.add(971))), py = positionGeometry.y; cloth.colorNode = mix(mix(mix(vec3(.07, .09, .14), vec3(.40, .38, .34), step(.35, h)), mix(vec3(.38, .05, .04), vec3(.05, .20, .30), step(.82, h)), step(.65, h)).mul(h2.mul(.5).add(.7)), mix(vec3(.42, .27, .19), vec3(.17, .10, .07), step(.7, h2)), step(.60, py)); cloth.emissiveNode = cloth.colorNode.mul(.10)
    put(crowd, [{ geo: join([new THREE.CapsuleGeometry(.17, .30, 2, 6).scale(1.15, 1, .75).translate(0, .30, 0), new THREE.SphereGeometry(.105, 7, 5).translate(0, .76, 0), box(.32, .16, .42, 0, -.04, .22)]), mat: cloth }], { reach: 200, cast: false })
    // pits: garages with a glass front above
    const PB = by('pits'), doors = []; for (let x = -27; x < 30; x += 7.7) doors.push(box(5.6, 3.3, .1, x, 0, 6.52)); const door = std(0x3a3d40, .5, .3); door.colorNode = mix(vec3(.05, .055, .06), vec3(.16, .17, .18), step(.12, fract(positionGeometry.y.mul(4))))
    put(PB, [{ geo: join([box(62, 4, 13), box(63, .35, 15, 0, 7.6, .6), box(62, .3, 14.5, 0, 4, .7)]), mat: std(0xc2c3c0, .75) }, { geo: join(doors), mat: door }, { geo: join([box(61, 3.4, 11.5, 0, 4.2, -.4)]), mat: facade({ bay: 2.4, storey: 3.4, wide: .94, tall: .8, sill: .08, tones: [0x9a9c9b, 0x9a9c9b, 0x9a9c9b] }) }], { reach: 1200 })
    // the gantry over the start line, and a lighter one at every kilometre and 500 m before the end
    const over = s => { const f = R.frame(s); return { x: f.x, z: f.z, y: f.y - .2, r: Math.atan2(-f.tx, -f.tz), s: 1 } }, W = R.HALF + 2.6, G = over(60), frame = [box(.35, 7.4, .35, -W), box(.35, 7.4, .35, W), box(W * 2, .14, .14, 0, 5.7), box(W * 2, .14, .14, 0, 7.2)]
    put([G], [{ geo: join(frame), mat: grey }, { geo: join([box(W * 2 - .5, 1.35, .12, 0, 5.85)]), mat: dark }, { geo: join([new THREE.PlaneGeometry(W * 2 - .6, 1.3).translate(0, 6.53, .09), new THREE.PlaneGeometry(W * 2 - .6, 1.3).rotateY(Math.PI).translate(0, 6.53, -.09)]), mat: sign('EUC GAME', '#07131d', '#35c9dd', 118, 1024, 104) }], { reach: 1200 }); for (const l of [-W, W]) { const p = spot(60, l); solid.push({ x: p.x, z: p.z, r: .25, kind: 'tree' }) }
    for (const [m, t] of [[1000, '1 KM'], [2000, '2 KM'], [3010, '3 KM'], [R.N - 500, 'LAST 500 M']]) { const s = lap(m) + 14; put([over(s)], [{ geo: join([-W, W].map(x => box(.9, 6.2, .5, x))), mat: std(m % 2000 ? 0x0c7fa3 : 0xd0471b, .7) }, { geo: join([box(W * 2 + .9, 1.5, .5, 0, 5.6)]), mat: dark }, { geo: join([new THREE.PlaneGeometry(W * 2 + .7, 1.4).translate(0, 6.35, .27), new THREE.PlaneGeometry(W * 2 + .7, 1.4).rotateY(Math.PI).translate(0, 6.35, -.27)]), mat: sign(t, m % 2000 ? '#0c7fa3' : '#d0471b', '#fff', 92, 1024, 92) }], { reach: 1200 }); for (const l of [-W, W]) { const p = spot(s, l); solid.push({ x: p.x, z: p.z, r: .5, kind: 'tree' }) } }
    // distance boards every 250 m, feather flags along the straights
    for (let m = 250; m < R.N - 550; m += 250) if (m % 1000) { const p = facing(lap(m), R.HALF + 3.1, -1); put([p], [{ geo: new THREE.PlaneGeometry(1.5, .8).translate(0, 1.5, .04), mat: sign(m + ' m', '#0f2f4a', '#fff', 150, 432, 232) }, { geo: join([box(1.5, .8, .05, 0, 1.1), box(.07, 1.2, .07, -.55), box(.07, 1.2, .07, .55)]), mat: dark }], { reach: 320 }) }
    const blade = new THREE.Shape(); blade.moveTo(.04, .9); blade.lineTo(.04, 4.1); blade.quadraticCurveTo(.12, 4.75, .55, 4.6); blade.quadraticCurveTo(.98, 4.3, .95, 3.4); blade.lineTo(.80, .9); const flags = [[], [], []], room = p => !taken(p.x, p.z, 1.5) && Math.abs(R.project(p.x, p.z).lat) > R.HALF + 2.5; let nf = 0
    for (const [a, b] of [[100, 320], [575, 790], [1330, 1440], [1620, 1725], [2250, 2370], [2500, 2620], [3210, 3330], [3400, 3510]]) for (let s = a; s < b; s += 22) for (const side of [-1, 1]) { const p = facing(s, side * (R.HALF + 4.2), -1); if (room(p)) flags[nf++ % 3].push({ ...p, r: p.r + (r() - .5) * .5 }) }
    flags.forEach((l, i) => { const m = std([0x12a5bd, 0xe2571c, 0xe9e7df][i], .85); m.side = THREE.DoubleSide; m.emissiveNode = vec3(...m.color.toArray()).mul(.10); put(l, [{ geo: join([new THREE.ShapeGeometry(blade, 8)]), mat: m }, { geo: join([new THREE.CylinderGeometry(.018, .03, 4.5, 6).translate(.02, 2.25, 0), box(.5, .05, .5)]), mat: dark }], { reach: 420 }) })
    // the podium, beside the straight behind the line
    const Q = spot(92, -(R.HALF + 5.4)), step3 = [[0, 1.05, 0xd9a21b, '1'], [-1.5, .75, 0xaeb4ba, '2'], [1.5, .5, 0xa8622c, '3']]
    put([Q], [{ geo: join([box(7.4, 3.3, .16, 0, 0, -1.1), box(7.4, .16, 3, 0, 0, 0)]), mat: dark }, { geo: new THREE.PlaneGeometry(7.2, 1.3).translate(0, 2.55, -1.0), mat: sign('EUC GAME', '#07131d', '#35c9dd', 150, 1024, 184) }], { reach: 600 }); for (const [x, h, col, t] of step3) put([Q], [{ geo: join([box(1.46, h, 1.3, x, .16, 0)]), mat: std(col, .5) }, { geo: new THREE.PlaneGeometry(.42, .42).translate(x, .16 + h / 2, .67), mat: sign(t, '#' + col.toString(16).padStart(6, '0'), '#14130f', 220, 256, 256) }], { reach: 600 }); solid.push({ x: Q.x, z: Q.z, r: 1.8, kind: 'tree' })
    // tyre walls outside the bends, brake boards before them
    const tyres = [], one = new THREE.TorusGeometry(.24, .10, 6, 14).rotateX(Math.PI / 2), pile = join([0, 1, 2, 3].map(i => one.clone().translate(0, .11 + i * .2, 0))), rubber = std(0, .92); rubber.colorNode = mix(vec3(.020, .020, .021), mix(vec3(.42, .025, .02), vec3(.55, .54, .52), step(.5, varying(hash(floor(instanceIndex.toFloat().div(6)))))), step(.60, positionGeometry.y)).mul(mx_noise_float(positionGeometry.mul(9)).mul(.2).add(.9))
    for (const b of BENDS) { const out = b.c > 0 ? -1 : 1; for (let s = b.a - 6; s < b.e + 22; s += .72) for (const k of [0, .62]) { const p = spot(s, out * (R.HALF + 8.5 + k)); if (Math.abs(R.project(p.x, p.z).lat) < R.HALF + 6) continue; tyres.push(p); if (!k) solid.push({ x: p.x, z: p.z, r: .42, kind: 'tree' }) } }
    put(tyres, [{ geo: pile, mat: rubber }], { reach: 330 })
    for (const m of [150, 100, 50]) { const l = BENDS.filter((b, i) => { const w = BENDS[(i || BENDS.length) - 1]; return ((b.a - w.e + R.N) % R.N) > m + 30 }).map(b => facing(b.a - m, (b.c > 0 ? -1 : 1) * (R.HALF + 3), -1)); put(l, [{ geo: new THREE.PlaneGeometry(1.1, .8).translate(0, 1.2, .04), mat: sign(String(m), '#f1efe8', '#111', 190, 320, 232) }, { geo: join([box(1.1, .8, .05, 0, .8), box(.07, 1, .07, -.4), box(.07, 1, .07, .4)]), mat: dark }], { reach: 320 }) }
    // boards on the rail of the straight, and flood lights
    const ads = [['EUC PLANET', '#0277bd', '#fff'], ['EUC STATS', '#101820', '#35c9dd'], ['EUC VIEWER', '#f2f0ea', '#0277bd']]; ads.forEach(([w, b, i], k) => { const l = []; for (let s = 345 + k * 14; s < 545; s += 42) for (const side of [-1, 1]) l.push(spot(s, side * (R.HALF + 2.6))); put(l, [{ geo: new THREE.PlaneGeometry(12, 1).translate(0, .75, .04), mat: sign(w, b, i, 74, 1024, 86) }, { geo: join([box(12, 1, .06, 0, .25), ...[-5, 0, 5].map(x => box(.08, 1, .5, x, 0, -.3))]), mat: dark }], { reach: 420 }) })
    const masts = []; for (let s = 90; s < R.N; s += 430) for (const l of [R.HALF + 20, -R.HALF - 20]) { const p = spot(s, l); if (!taken(p.x, p.z, 2) && Math.abs(R.project(p.x, p.z).lat) > R.HALF + 12) masts.push(p) } put(masts, [{ geo: join([new THREE.CylinderGeometry(.16, .34, 24, 10).translate(0, 12, 0), box(3.6, .15, .3, 0, 23.4), box(3.6, .15, .3, 0, 24.4), ...[0, 1, 2, 3, 4, 5].map(i => box(.8, .7, .25, -1.3 + (i % 3) * 1.3, 23.1 + (i > 2 ? 1 : 0), .3))]), mat: grey }], { reach: 1500 })
  }

  if (KIND === 'lake') {
    const plank = std(0x7d654a, .9); plank.colorNode = mix(vec3(.16, .115, .075), vec3(.32, .25, .18), mx_noise_float(positionGeometry.mul(vec3(3, 40, 40))).mul(.5).add(.5))
    const seat = []; for (let s = 120; s < R.N; s += 190) { const p = spot(s, -(R.HALF + 3.4), 0); seat.push({ ...p, r: p.r + Math.PI }); solid.push({ x: p.x, z: p.z, r: .6, kind: 'rock' }) }
    put(seat, [{ geo: join([0, 1, 2].map(i => box(1.8, .045, .12, 0, .44, .05 + i * .15)).concat([0, 1].map(i => box(1.8, .13, .035, 0, .62 + i * .19, -.10 - i * .05)))), mat: plank }, { geo: join([-.7, .7].flatMap(x => [box(.06, .44, .42, x, 0, .18), box(.06, .95, .05, x, 0, -.13)])), mat: dark }], { reach: 220 })
  }
}
