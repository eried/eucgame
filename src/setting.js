// What people have built along the newer tracks: a race circuit, the edge of Warsaw, a lake shore. All shapes are made here, no files.
import * as THREE from 'three/webgpu'
import { abs, attribute, cameraPosition, float, floor, fract, hash, instanceIndex, length, max, mix, mx_noise_float, normalGeometry, positionGeometry, positionLocal, positionWorld, sin, smoothstep, step, texture, time, uv, varying, vec2, vec3 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import * as R from './road.js'
import { BENDS } from './roadside.js'
import { planCity, makeCity } from './city.js'
import { onSquare } from './oldtown.js'
import { podium } from './podium.js'
import { findStops } from './stops.js'
import { lap, PAINT } from './racepaint.js'
import { LANE, logo, makePits } from './pits.js'
import { rng } from './util.js'

const KIND = R.PLACE.kind
/** stretches with a tree every few metres on both sides [from, to] */
export const AVENUE = []

export const plan = []
const inside = (p, q, m) => { const c = Math.cos(p.r), n = Math.sin(p.r); for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) { const a = i / 2 * (q.w / 2 - .1), b = j * (q.d / 2 - .1), C = Math.cos(q.r), N = Math.sin(q.r), dx = q.x + C * a + N * b - p.x, dz = q.z - N * a + C * b - p.z; if (Math.abs(dx * c - dz * n) < p.w / 2 + m && Math.abs(dx * n + dz * c) < p.d / 2 + m) return true } return false }
/** a building at a place, turned by r. Not where it would stand on a road (free: metres it keeps from one) or in another building */
const E = (kind, x, z, r, w, d, free = 4.2, o = {}) => {
  const c = Math.cos(r), n = Math.sin(r), spots = []; for (let a = -1; a <= 1; a += Math.min(1, 12 / w)) for (const b of [-1, 0, 1]) spots.push([x + c * a * w / 2 + n * b * d / 2, z - n * a * w / 2 + c * b * d / 2])
  if (spots.some(p => Math.abs(R.project(...p).lat) < R.HALF + free)) return false; const q = { kind, x, z, r, w, d, s: 1, ...o }, reach = Math.hypot(w, d) / 2; if (plan.some(p => Math.hypot(p.x - x, p.z - z) < reach + Math.hypot(p.w, p.d) / 2 && (inside(p, q, 0) || inside(q, p, 0)))) return false
  q.y = Math.min(...spots.map(p => R.height(...p))); if (q.y < R.WATER + .5) return false; plan.push(q); return true }
const B = (kind, s, side, off, w, d, o = {}) => { const f = R.frame(s), l = side * (R.HALF + off + d / 2); return E(kind, f.x - f.tz * l, f.z + f.tx * l, Math.atan2(f.tz * side, -f.tx * side), w, d, Math.min(off, 5) - .2, o) }     // beside the road, its front turned to it
if (R.CITY) planCity(B, E)
/** where a courier picks up and hands over */
export const STOPS = R.CITY ? findStops(plan) : { eats: [], doors: [] }
if (KIND === 'circuit') { for (let s = 40; s < 330; s += 58) B('stand', s + 20, 1, 9, 52, 13); for (let s = 20; s < 330; s += 64) B('pits', s + 26, -1, 10, 62, 13); for (const b of BENDS) if (b.e - b.a < 70) B('stand', (b.a + b.e) / 2, b.c > 0 ? -1 : 1, 24, 52, 13) }
/** the pavement of a city, where nothing grows */
export const paved = (x, z) => R.CITY ? Math.abs(R.project(x, z).lat) < R.HALF + 9.6 || onSquare(x, z, 14) : KIND === 'circuit' && inLane(R.project(x, z))
const inLane = q => q.lat < -LANE.near + .4 && q.lat > -LANE.far - 1 && q.s > LANE.a - 1 && q.s < LANE.b + 1
/** true where a building stands, with room m around it: nothing grows there */
export const taken = (x, z, m = 0) => plan.some(p => { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > (40 + m) ** 2) return false; const c = Math.cos(p.r), n = Math.sin(p.r); return Math.abs(dx * c - dz * n) < p.w / 2 + m && Math.abs(dx * n + dz * c) < p.d / 2 + m })

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z).toNonIndexed()
const join = l => mergeGeometries(l.map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k in q.attributes) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q }))
const std = (color, roughness = .8, metalness = 0) => new THREE.MeshStandardNodeMaterial({ color, roughness, metalness })

/** a wall with windows, worked out from the place on the wall: bay and storey in metres, glass share of the bay */
function facade({ bay = 3.1, storey = 2.8, wide = .52, tall = .5, sill = .32, tones, ground = 0, lit = 0, plain = false, doors = null }) {      // plain: a house has one colour, else the third tone comes in stripes. doors: behind which balconies the glass goes down to the floor: number of the first column, every how many, how many columns
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, n = abs(normalGeometry), side = step(.5, n.x), wall = step(n.y, .5), u = mix(p.x, p.z, side).add(400), v = p.y.sub(ground), own = varying(hash(instanceIndex.add(17)))
  const a = fract(u.div(bay)), b = fract(v.div(storey)), cell = floor(u.div(bay)).add(floor(v.div(storey)).mul(37)).add(own.mul(911)), px = length(positionWorld.sub(cameraPosition)).mul(.0012).add(.004)
  const slot = (t, mid, half, w) => smoothstep(half.add ? half.add(w) : float(half).add(w), float(half).sub(w), abs(t.sub(mid))), on = step(0, v).mul(wall)
  const col = doors && floor(u.div(bay)).sub(doors[0]).add(.01), balcony = doors ? step(.99, col).mul(step(col, doors[2] - 1.5)).mul(step(fract(col.sub(1).div(doors[1])), .5 / doors[1])).mul(step(.5, normalGeometry.z)) : float(0), low = mix(float(sill), float(.03), balcony), mid = low.add(sill + tall).div(2), half = float(sill + tall).sub(low).div(2)
  const glass = slot(a, .5, wide / 2, px.div(bay)).mul(slot(b, mid, half, px.div(storey))).mul(on), frame = slot(a, .5, wide / 2 + .03, px.div(bay)).mul(slot(b, mid, half.add(.03), px.div(storey))).mul(on).sub(glass).max(0), cross = smoothstep(float(.012).add(px.div(bay)), .006, abs(a.sub(.5))).mul(glass)
  const seam = max(smoothstep(px.add(.02).div(storey), 0, abs(b.sub(.02))), smoothstep(px.add(.02).div(bay), 0, abs(a.sub(.01)))).mul(on).mul(.16), rnd = hash(cell), lace = step(.45, rnd)
  const c = tones.map(t => new THREE.Color(t)), T = i => vec3(c[i].r, c[i].g, c[i].b), stripe = step(.62, hash(floor(u.div(bay * 3)).add(own.mul(57)))), paint = plain ? c.slice(1).reduce((a, _, i) => mix(a, T(i + 1), step((i + 1) / c.length, own)), T(0)) : mix(mix(T(0), T(1), step(.5, own)), T(2), stripe), dirt = mx_noise_float(vec3(u.mul(.35), v.mul(.09), own.mul(9))).mul(.5).add(.5), streak = mx_noise_float(vec3(u.mul(2.4), v.mul(.16), 4)).mul(.5).add(.5)
  const plaster = paint.mul(mix(.80, 1.06, dirt)).mul(mix(.90, 1, streak)).mul(float(1).sub(seam)).mul(mix(.72, 1, smoothstep(0, 1.6, p.y)))
  const pane = mix(vec3(.030, .036, .042), vec3(.34, .32, .28), lace.mul(smoothstep(sill, sill + tall, b).mul(.6).add(.25)).mul(hash(cell.add(3))))
  m.colorNode = mix(mix(mix(plaster, vec3(.66, .65, .62), frame), pane, glass), vec3(.62, .61, .58), cross); m.roughnessNode = mix(float(.88), float(.12), glass.mul(cross.oneMinus())); m.emissiveNode = m.colorNode.mul(vec3(.055, .068, .085)); if (lit) m.emissiveNode = m.emissiveNode.add(mix(vec3(1, .62, .30), vec3(.85, .80, .66), hash(cell.add(5))).mul(step(float(1).sub(lit), hash(cell.add(9)))).mul(lace.mul(.4).add(.35)).mul(glass).mul(cross.oneMinus()).mul(.8)); return m
}

/** words on a board, drawn once */
function sheet(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

export function makeSetting(scene, cells, solid, all, signs, ground, lite, shops) {
  if (KIND === 'desert') return
  const r = rng(5), by = k => plan.filter(p => p.kind === k).map(p => ({ ...p, y: p.y - .25 })), put = (list, parts, o) => { if (list.length) all.push(...cells(scene, list, 260, parts, o)) }
  const spot = (s, l, turn = 0) => { const f = R.frame(s), x = f.x - f.tz * l, z = f.z + f.tx * l; return { x, z, y: R.height(x, z), r: Math.atan2(f.tz * Math.sign(l || 1), -f.tx * Math.sign(l || 1)) + turn, s: 1 } }     // +z looks at the road
  const facing = (s, l, way) => { const f = R.frame(s); return { ...spot(s, l), r: Math.atan2(f.tx * way, f.tz * way) } }, grey = std(0x8d8f8e, .55, .6), dark = std(0x2b2c2d, .8), concrete = std(0x8f8b83, .93)
  const wallOf = p => { const n = Math.ceil(p.w / 1.6), c = Math.cos(p.r), q = Math.sin(p.r); for (let i = 0; i <= n; i++) { const a = (i / n - .5) * p.w, b = p.d / 2 - .8; solid.push({ x: p.x + c * a + q * b, z: p.z - q * a + c * b, r: .9, kind: 'tree' }) } }; plan.filter(p => p.kind !== 'bied' && p.kind !== 'orlen').forEach(wallOf); for (const p of plan) { const c = Math.cos(p.r), q = Math.sin(p.r), row = (x0, x1, z) => { for (let x = x0; x <= x1; x += 1.6) solid.push({ x: p.x + c * x + q * z, z: p.z - q * x + c * z, r: .9, kind: 'tree' }) }; if (p.kind === 'bied') row(-19, 19, -3.8); if (p.kind === 'orlen') row(-14, 4, -6.3) }

  if (KIND === 'poland') {
    const balcony = (w, storeys, d, step0) => { const l = []; for (let x = -w / 2 + step0 * 1.5; x < w / 2 - 2; x += step0 * 3) for (let k = 1; k < storeys; k++) { const y = k * 2.8 + .1; l.push(box(3.0, .14, 1.15, x, y, d / 2 + .57), box(3.0, .92, .06, x, y + .14, d / 2 + 1.12), box(.06, .92, 1.1, x - 1.47, y + .14, d / 2 + .57), box(.06, .92, 1.1, x + 1.47, y + .14, d / 2 + .57)) } return join(l) }
    const flats = facade({ tones: [0xebe8e0, 0xd3d8d8, 0x9c6b45], wide: .66, tall: .62, sill: .2, lit: .14 }), rails = std(0x8fa9ae, .10, .1), roof = std(0x4c4a47, .95)
    put(by('tower'), [{ geo: join([box(22, 31, 13)]), mat: flats }, { geo: balcony(22, 11, 13, 3.1), mat: rails, reach: 420 }, { geo: join([box(22.5, .7, 13.5, 0, 31), box(6, 2.6, 5, 2, 31.6), box(.12, 5, .12, -5, 31.6)]), mat: roof }], { reach: 1500 })
    put(by('slab'), [{ geo: join([box(52, 14.2, 11.5)]), mat: flats }, { geo: balcony(52, 5, 11.5, 3.1), mat: rails, reach: 420 }, { geo: join([box(52.5, .6, 12, 0, 14.2), ...[-17, 0, 17].map(x => box(2.2, 1.3, 1.4, x, 14.8)), ...[-19, -6, 7, 20].map(x => box(2.6, .2, 1.7, x, 2.55, 6.5))]), mat: roof }], { reach: 1500 })
    makeCity({ scene, put, by, spot, facing, facade, sheet, std, box, join, solid, r, paint: PAINT, eats: STOPS.eats, signs, shops, plan, ground })
    // the Palace of Culture, 237 m high, seen over the roofs
    const stone = facade({ bay: 3.4, storey: 3.9, wide: .40, tall: .62, sill: .2, tones: [0xb6aa92, 0xb6aa92, 0xaea188], lit: .05 }), P = [box(118, 34, 84), box(58, 62, 58), box(42, 140, 42), box(34, 162, 34), box(24, 178, 24), box(14, 190, 14)]; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) P.push(box(12, 48, 12, a * 53, 0, b * 36), box(6, 58, 6, a * 53, 0, b * 36), box(9, 150, 9, a * 18.5, 0, b * 18.5))
    const x = 60, z = 118, far = { x, z, y: R.height(x, z) - 1.5, r: Math.PI / 2, s: .7 }; put([far], [{ geo: join(P), mat: stone }, { geo: join([new THREE.ConeGeometry(5, 26, 8).translate(0, 203, 0), new THREE.CylinderGeometry(.5, 1.2, 26, 6).translate(0, 224, 0)]), mat: grey }], { reach: 4000 })
  }

  if (KIND === 'circuit') {
    const team = std(0xffffff, .45); team.colorNode = texture(signs, uv()).rgb.mul(.9); team.emissiveNode = team.colorNode.mul(.16)       // every logo of the track
    // grandstands: concrete steps, seats, a roof on steel posts, people
    const steps = [], seats = [], n = 12; for (let i = 0; i < n; i++) { const y = 1.1 + i * .45, z = 5.4 - i * .85; steps.push(box(52, y, .86, 0, 0, z)); seats.push(box(51, .07, .36, 0, y + .36, z - .1), box(51, .34, .05, 0, y + .43, z - .28)) }
    const S = by('stand'), blue = std(0x1c4f8a, .6); S.forEach((p, i) => { const k = ['planet2', 'tyres2', 'lean2', 'stats2', 'seat2'][i % 5]; put([p], [{ geo: join([-17.4, 0, 17.4].map(x => logo(k, 17.2, 1.045, x, 1.12, 5.86)).concat([-18, -6, 6, 18].map(x => logo(k, 11.9, .723, x, 10.6, 6.68)))), mat: team }], { reach: 700, cast: false }) }); put(S, [{ geo: join(steps), mat: concrete }, { geo: join(seats), mat: blue, reach: 260 }, { geo: join([box(53, .28, 13.6, 0, 10.6, -.2), box(53, .8, .12, 0, 10.2, 6.6), ...[-25, -12.5, 0, 12.5, 25].flatMap(x => [box(.3, 10.6, .3, x, 0, -5.8), box(.2, .4, 12, x, 10.2, 0)]), box(52, 10.4, .15, 0, 0, -6.2)]), mat: std(0xb7bab9, .6, .3) }], { reach: 1200 })
    const crowd = []; for (const p of S) for (let i = 0; i < n; i++) for (let a = -25; a < 25; a += .62) { if (r() > .55) continue; const z = 5.3 - i * .85, x = a + r() * .2, c = Math.cos(p.r), q = Math.sin(p.r); crowd.push({ x: p.x + c * x + q * z, z: p.z - q * x + c * z, y: p.y + 1.5 + i * .45, r: p.r + (r() - .5) * .7, s: .92 + r() * .14 }) }
    const cloth = new THREE.MeshLambertNodeMaterial(), h = varying(hash(instanceIndex.add(5))), h2 = varying(hash(instanceIndex.add(971))), py = positionGeometry.y; const py0 = positionGeometry, skin0 = max(step(.62, py), step(.255, abs(py0.x)).mul(step(py, .24)).mul(step(-.01, py)).mul(step(.16, py0.z))), hair = step(.62, py).mul(max(step(.80, py), step(py0.z, -.02).mul(step(.70, py)))); cloth.colorNode = mix(mix(mix(vec3(.07, .09, .14), vec3(.40, .38, .34), step(.35, h)), mix(vec3(.38, .05, .04), vec3(.05, .20, .30), step(.82, h)), step(.65, h)).mul(mix(vec3(1), vec3(hash(instanceIndex.add(17)), hash(instanceIndex.add(23)), hash(instanceIndex.add(29))).mul(1.5).add(.35), .75)).mul(h2.mul(.5).add(.7)), mix(vec3(.42, .27, .19), vec3(.17, .10, .07), step(.7, h2)), skin0); cloth.colorNode = mix(mix(cloth.colorNode, vec3(.045, .055, .085), step(py, .02).mul(step(.10, py0.z)).mul(step(abs(py0.x), .24))), mix(vec3(.05, .035, .025), mix(vec3(.30, .20, .10), vec3(.35, .06, .05), step(.8, h)), step(.55, h2)), hair); cloth.emissiveNode = cloth.colorNode.mul(.10); { const up = py.max(0), a = hash(instanceIndex.add(311)), b = hash(instanceIndex.add(677)); const c9 = hash(instanceIndex.add(41)), arm = step(.19, abs(py0.x)).mul(step(.0, py0.y)).mul(step(py0.y, .56)).mul(step(.80, c9)) /* one in five has their arms up */; cloth.positionNode = positionLocal.add(vec3(0, float(.50).sub(py0.y).mul(1.9).max(0).mul(arm), py0.z.mul(-.6).mul(arm))).add(vec3(a.sub(.5).mul(.30).mul(up), b.mul(-.06).mul(up), b.sub(.4).mul(.36).mul(up))) }      // one leans over, one sits back
    put(crowd, [{ geo: join([new THREE.CylinderGeometry(.205, .165, .46, 8).scale(1, 1, .62).translate(0, .27, 0), new THREE.SphereGeometry(.2, 8, 4, 0, 6.3, 0, 1.57).scale(1.02, .45, .64).translate(0, .50, 0), new THREE.CylinderGeometry(.05, .055, .12, 6).translate(0, .62, 0), new THREE.SphereGeometry(.105, 8, 6).scale(.86, 1.12, .98).translate(0, .765, .01), ...[-1, 1].flatMap(a => [new THREE.CylinderGeometry(.052, .044, .32, 5).rotateZ(a * .16).translate(a * .245, .36, .02), new THREE.CylinderGeometry(.044, .034, .30, 5).rotateX(1.25).rotateY(-a * .35).translate(a * .225, .185, .15), new THREE.CylinderGeometry(.075, .06, .44, 6).rotateX(1.5).translate(a * .095, .02, .22), new THREE.CylinderGeometry(.055, .042, .42, 6).translate(a * .10, -.21, .43), box(.09, .07, .22, a * .10, -.45, .48)])]), mat: cloth }], { reach: 200, cast: false })
    makePits({ scene, put, by, spot, facing, team, logos: signs, std, box, join, solid, r, all, ground, lite })
    // the gantry over the start line, and a lighter one at every kilometre and 500 m before the end
    const over = s => { const f = R.frame(s); return { x: f.x, z: f.z, y: f.y - .2, r: Math.atan2(-f.tx, -f.tz), s: 1 } }, W = R.HALF + 2.6, G = over(60), frame = [box(.35, 7.4, .35, -W), box(.35, 7.4, .35, W), box(W * 2, .14, .14, 0, 5.7), box(W * 2, .14, .14, 0, 7.2)]
    put([G], [{ geo: join(frame), mat: grey }, { geo: join([box(W * 2 - .5, 1.35, .12, 0, 5.85)]), mat: dark }, { geo: join([logo('game', W * 2 - .6, 1.3, 0, 6.53, .09), logo('game', W * 2 - .6, 1.3, 0, 6.53, -.09, Math.PI)]), mat: team }], { reach: 1200 }); for (const l of [-W, W]) { const p = spot(60, l); solid.push({ x: p.x, z: p.z, r: .25, kind: 'tree' }) }
    for (const [m, t] of [[1000, 1], [2000, 2], [3010, 3], [R.N - 500, 500]]) { const s = lap(m) + 14; put([over(s)], [{ geo: join([-W, W].map(x => box(.9, 6.2, .5, x))), mat: std(m % 2000 ? 0x0c7fa3 : 0xd0471b, .7) }, { geo: join([box(W * 2 + .9, 1.5, .5, 0, 5.6)]), mat: dark }, { geo: join([logo('far' + t, W * 2 + .7, 1.4, 0, 6.35, .27), logo('far' + t, W * 2 + .7, 1.4, 0, 6.35, -.27, Math.PI)]), mat: team }], { reach: 1200 }); for (const l of [-W, W]) { const p = spot(s, l); solid.push({ x: p.x, z: p.z, r: .5, kind: 'tree' }) } }
    // distance boards every 250 m, feather flags along the straights
    for (let m = 250; m < R.N - 550; m += 250) if (m % 1000) { const p = facing(lap(m), R.HALF + 3.1, -1); put([p], [{ geo: logo('m' + m, 1.5, .8, 0, 1.5, .04), mat: team }, { geo: join([box(1.5, .8, .05, 0, 1.1), box(.07, 1.2, .07, -.55), box(.07, 1.2, .07, .55)]), mat: dark }], { reach: 320 }) }
    const blade = new THREE.Shape(); blade.moveTo(0, .72); blade.lineTo(0, 4.1); blade.quadraticCurveTo(.12, 4.75, .55, 4.6); blade.quadraticCurveTo(.98, 4.3, .95, 3.4); blade.lineTo(.84, 1.15); blade.quadraticCurveTo(.45, 1.05, 0, .72); const flags = [[], [], []], room = p => !taken(p.x, p.z, 1.5) && !paved(p.x, p.z) && Math.abs(R.project(p.x, p.z).lat) > R.HALF + 2.5; let nf = 0
    for (const [a, b] of [[100, 320], [575, 790], [1330, 1440], [1620, 1725], [2250, 2370], [2500, 2620], [3210, 3330], [3400, 3510]]) for (let s = a; s < b; s += 22) for (const side of [-1, 1]) { const p = facing(s, side * (R.HALF + 4.2), -1); if (room(p)) flags[nf++ % 3].push({ ...p, r: p.r + (r() - .5) * .5 }) }
    flags.forEach((l, i) => { const m = std([0x12a5bd, 0xe2571c, 0xb9b6ad][i], .85); m.side = THREE.DoubleSide; const base = vec3(...m.color.toArray()), P0 = positionGeometry, slant = P0.y.sub(P0.x.mul(.9)), other = vec3(...new THREE.Color([0xd8d5cc, 0x17222c, 0xb02a1c][i]).toArray()), far = step(.5, hash(instanceIndex.add(7)))
      m.colorNode = mix(mix(base, other, max(step(slant, 1.35), step(1.55, slant).mul(step(slant, 1.68)))), other, step(3.55, slant).mul(step(slant, 3.75))).mul(sin(P0.y.mul(5.5).add(P0.x.mul(3))).mul(.07).add(.93)); m.emissiveNode = m.colorNode.mul(.05); m.positionNode = positionLocal.add(vec3(0, 0, sin(P0.y.mul(2.1).add(time.mul(3.2)).add(far.mul(2))).mul(P0.x.max(0)).mul(.13).add(P0.x.max(0).pow(2).mul(sin(time.mul(1.3).add(far.mul(3))).mul(.12).add(.20))))); put(l, [{ geo: join([new THREE.ShapeGeometry(blade, 8)]), mat: m }, { geo: join([new THREE.CylinderGeometry(.022, .036, 4.3, 7).translate(-.01, 2.15, 0), box(.5, .05, .5)]), mat: dark }], { reach: 420 }) })
    const Q = spot(92, R.HALF + 5.6); put([Q], podium(), { reach: 600 }); for (const x of [-2.6, 0, 2.6]) solid.push({ x: Q.x + Math.cos(Q.r) * x, z: Q.z - Math.sin(Q.r) * x, r: 1.5, kind: 'tree' })          // the podium, beside the straight behind the line
    // tyre walls outside the bends, brake boards before them
    const tyres = [], one = new THREE.TorusGeometry(.24, .10, 6, 14).rotateX(Math.PI / 2), pile = join([0, 1, 2, 3].map(i => one.clone().translate(0, .11 + i * .2, 0))), rubber = std(0, .92); rubber.colorNode = mix(vec3(.020, .020, .021), mix(vec3(.42, .025, .02), vec3(.55, .54, .52), step(.5, varying(hash(floor(instanceIndex.toFloat().div(6)))))), step(.60, positionGeometry.y)).mul(mx_noise_float(positionGeometry.mul(9)).mul(.2).add(.9))
    for (const b of BENDS) { const out = b.c > 0 ? -1 : 1; for (let s = b.a - 6; s < b.e + 22; s += .72) for (const k of [0, .62]) { const p = spot(s, out * (R.HALF + 8.5 + k)); if (Math.abs(R.project(p.x, p.z).lat) < R.HALF + 6) continue; tyres.push(p); if (!k) solid.push({ x: p.x, z: p.z, r: .42, kind: 'tree' }) } }
    put(tyres, [{ geo: pile, mat: rubber }], { reach: 330 })
    for (const m of [150, 100, 50]) { const l = BENDS.filter((b, i) => { const w = BENDS[(i || BENDS.length) - 1]; return ((b.a - w.e + R.N) % R.N) > m + 30 }).map(b => facing(b.a - m, (b.c > 0 ? -1 : 1) * (R.HALF + 3), -1)); put(l, [{ geo: logo('b' + m, 1.1, .8, 0, 1.2, .04), mat: team }, { geo: join([box(1.1, .8, .05, 0, .8), box(.07, 1, .07, -.4), box(.07, 1, .07, .4)]), mat: dark }], { reach: 320 }) }
    // boards on the rail of the straight, and flood lights
    const ads = ['planet3', 'stats3', 'viewer3']; ads.forEach((w, k) => { const l = []; for (let s = 345 + k * 14; s < 545; s += 42) for (const side of [-1, 1]) l.push(spot(s, side * (R.HALF + 2.6))); put(l, [{ geo: logo(w, 12, 1, 0, .75, .04), mat: team }, { geo: join([box(12, 1, .06, 0, .25), ...[-5, 0, 5].map(x => box(.08, 1, .5, x, 0, -.3))]), mat: dark }], { reach: 420 }) })
    const masts = []; for (let s = 90; s < R.N; s += 430) for (const l of [R.HALF + 20, -R.HALF - 20]) { const p = spot(s, l); if (!taken(p.x, p.z, 2) && Math.abs(R.project(p.x, p.z).lat) > R.HALF + 12) masts.push(p) } put(masts, [{ geo: join([new THREE.CylinderGeometry(.16, .34, 24, 10).translate(0, 12, 0), box(3.6, .15, .3, 0, 23.4), box(3.6, .15, .3, 0, 24.4), ...[0, 1, 2, 3, 4, 5].map(i => box(.8, .7, .25, -1.3 + (i % 3) * 1.3, 23.1 + (i > 2 ? 1 : 0), .3))]), mat: grey }], { reach: 1500 })
  }

  if (KIND === 'lake') {
    const plank = std(0x7d654a, .9); plank.colorNode = mix(vec3(.16, .115, .075), vec3(.32, .25, .18), mx_noise_float(positionGeometry.mul(vec3(3, 40, 40))).mul(.5).add(.5))
    const seat = []; for (let s = 120; s < R.N; s += 190) { if (R.PATH[s] > 0) continue; const p = spot(s, -(R.HALF + 3.4), 0); seat.push({ ...p, r: p.r + Math.PI }); solid.push({ x: p.x, z: p.z, r: .6, kind: 'rock' }) }
    put(seat, [{ geo: join([0, 1, 2].map(i => box(1.8, .045, .12, 0, .44, .05 + i * .15)).concat([0, 1].map(i => box(1.8, .13, .035, 0, .62 + i * .19, -.10 - i * .05)))), mat: plank }, { geo: join([-.7, .7].flatMap(x => [box(.06, .44, .42, x, 0, .18), box(.06, .95, .05, x, 0, -.13)])), mat: dark }], { reach: 220 })
  }
}
