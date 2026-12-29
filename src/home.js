// At home, before the first day: a photographed living room all round the phone, with a bike and a Onewheel standing in it. It floats high above the track, so nothing of the street shows.
// The room is one picture (tools/bake-room.mjs), taken 1.5 m above the carpet. What stands in it is built here, lit by that same picture.
import * as THREE from 'three/webgpu'
import { wheelBolt } from './logos.js'
import { positionLocal, positionGeometry as pg, texture, vec2, vec3, atan, asin, normalize, uniform, uv, length, smoothstep, mx_noise_float, float, mix, attribute, sin, cos, fract, abs } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { smooth, lerp, clamp } from './util.js'
import { put, wristOf, along } from './hands.js'
import { SUN } from './sky.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), plain = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q }
export const UP = 300, EYE = 1.5
/** light that is added to the picture; the fourth channel, which post.js reads, stays as it was */
const GLOW = { transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }
/** the room's walls around the place where the photo was taken, metres, measured in the photo from its corners and skirting board; at: the window wall in the picture. The photo is folded onto them, so things stay in place when the camera moves */
const WALL = { at: .553, front: 2.345, back: 4.71, left: 2.43, right: 3.65, up: 2.54 }
const BRICK = V(.33, 0, -1.02)
/** a night at home in five seconds: when, the light on everything (r, g, b), the sun or moon on the floor (r, g, b) */
const DAY = [[0, .84, .84, .86, 2.4, 2.0, 1.4], [.75, .80, .62, .44, 3.4, 1.9, .75], [1.2, .52, .30, .27, .5, .16, .08], [1.42, .20, .15, .17, 0, 0, 0], [1.52, .62, .42, .20, 0, 0, 0], [2.0, .60, .40, .19, 0, 0, 0], [2.1, .075, .10, .20, 0, 0, 0], [2.35, .062, .085, .17, 3.0, 4.0, 5.4], [3.0, .062, .085, .17, 2.4, 3.2, 4.6], [3.15, .14, .15, .25, 0, 0, 0], [3.55, .46, .37, .40, 1.2, .6, .3], [4.0, .78, .64, .50, 3.4, 2.1, 1.0], [4.6, .90, .87, .84, 2.4, 2.0, 1.4], [9, .92, .90, .87, 2.2, 1.9, 1.4]], NIGHT = 2.05, NIGHT_END = 3.15
const VIEW = .538      // the part of the picture you look at, 0 to 1 from its left edge
/** a place on the carpet: at this part of the picture, d metres away. Local space, you look to -z */
const spot = (u, d) => { const a = (u - VIEW) * Math.PI * 2; return V(Math.sin(a) * d, 0, -Math.cos(a) * d) }

/** the light of the room for the things in it: the picture, tiny, with its lamps and windows as bright as they were */
function glow(img) {
  const w = 128, h = 64, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); const p = g.getImageData(0, 0, w, h).data, out = new Uint16Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, o = ((h - 1 - y) * w + x) * 4; for (let k = 0; k < 3; k++) { const v = Math.min(.97, (p[i + k] / 255) ** 2.2); out[o + k] = THREE.DataUtils.toHalfFloat(v / (1 - v)) } out[o + 3] = THREE.DataUtils.toHalfFloat(1) }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; return t
}

export class Home {
  constructor(scene, pic) {
    this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.dim = uniform(1); this.env = glow(pic.image); this.mats = []
    pic.wrapS = THREE.RepeatWrapping; pic.generateMipmaps = false; pic.minFilter = THREE.LinearFilter; pic.colorSpace = THREE.NoColorSpace; pic.needsUpdate = true
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false }), d = normalize(positionLocal), c = texture(pic, vec2(atan(d.x, d.z.negate()).div(Math.PI * 2).add(VIEW), asin(d.y).div(Math.PI).add(.5))).rgb.pow(2.2)
    // the sun through the window: from every spot in the room back along its ray to the window wall. ray: how far aside and how high per metre of depth
    this.ray = uniform(new THREE.Vector2()); this.beamC = uniform(new THREE.Color(0, 0, 0)); const A = (VIEW - WALL.at) * Math.PI * 2, X = positionLocal.x.mul(Math.cos(A)).sub(positionLocal.z.mul(Math.sin(A))), far = positionLocal.x.mul(Math.sin(A)).add(positionLocal.z.mul(Math.cos(A))).add(WALL.front), wx = X.add(far.mul(this.ray.x)), wy = positionLocal.y.add(EYE).add(far.mul(this.ray.y)), soft = far.mul(.022).add(.02), box = (v, a, b) => smoothstep(float(a).sub(soft), float(a).add(soft), v).mul(smoothstep(float(b).add(soft), float(b).sub(soft), v))
    const pane = box(wx, -.75, .12).add(box(wx, .17, 1.02)).mul(box(wy, .72, 1.62).add(box(wy, 1.67, 2.35)))
    m.colorNode = c.div(float(1).sub(c.min(.62))).mul(this.dim).mul(vec3(1).add(this.beamC.mul(pane).mul(smoothstep(.02, .6, far))))
    const room = new THREE.Mesh(new THREE.BoxGeometry(WALL.left + WALL.right, WALL.up + EYE, WALL.front + WALL.back).translate((WALL.right - WALL.left) / 2, (WALL.up - EYE) / 2, (WALL.back - WALL.front) / 2).rotateY((VIEW - WALL.at) * Math.PI * 2), m); room.position.y = EYE; room.renderOrder = -4; room.frustumCulled = false; this.ball = room; this.root.add(room)
    this.stuff = new THREE.Group(); this.root.add(this.stuff); this.bike(); this.board(); this.parcel(); this.shineOut(); this.wonder(); this.charger(); this.lens = { expo: 1.12, dof: .42, glow: 0, tint: new THREE.Vector3(1, 1, 1) }
  }
  /** a paint of this room */
  mat(color, roughness, metalness = 0, o = {}) { const m = new THREE.MeshStandardNodeMaterial({ color, roughness, metalness, fog: false, ...o }); m.envMap = this.env; this.mats.push(m); return m }
  put(o, geos, m) { const q = new THREE.Mesh(mergeGeometries(geos.map(plain)), m); q.castShadow = q.receiveShadow = true; o.add(q); return q }
  /** the soft dark under a thing: w wide, l long */
  shade(o, w, l, k = .62, x = 0, z = 0) { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false }); m.colorNode = vec3(.018, .014, .010); m.opacityNode = smoothstep(.5, .06, length(uv().sub(.5))).pow(1.5).mul(k); const q = new THREE.Mesh(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x, .004, z), m); o.add(q) }
  /** a town bike on its stand, front to -x */
  bike() {
    const o = new THREE.Group(), R = .335, A = V(-.53, R, 0), Bk = V(.52, R, 0), BB = V(.09, .285, 0), seat = V(.235, .80, 0), head = V(-.335, .82, 0), low = V(-.375, .70, 0), bar = V(-.30, 1.02, 0)
    const tube = (r, ...p) => new THREE.TubeGeometry(p.length > 2 ? new THREE.CatmullRomCurve3(p) : new THREE.LineCurve3(...p), p.length > 2 ? 28 : 1, r, 12), tor = (r, t, c) => new THREE.TorusGeometry(r, t, 12, 72).translate(c.x, c.y, c.z), cyl = (r, l, c) => new THREE.CylinderGeometry(r, r, l, 20).rotateX(Math.PI / 2).translate(c.x, c.y, c.z)
    const paint = this.mat(0x2b5f6e, .30, .15), rubber = this.mat(0x141414, .85), steel = this.mat(0xb9bdc0, .38, .9), skin = this.mat(0x6a3c1f, .55), dark = this.mat(0x1c1d1f, .5, .3)
    this.put(o, [tube(.0165, low, BB), tube(.015, head, V(.20, .705, 0)), tube(.0155, BB, seat), tube(.018, V(-.325, .86, 0), V(-.39, .655, 0)), ...[-1, 1].flatMap(s => [tube(.0085, V(.10, .285, s * .02), V(.52, R, s * .062)), tube(.0075, V(.225, .75, s * .012), V(.52, R, s * .062)), tube(.0105, V(-.39, .66, s * .035), V(-.43, .54, s * .052), A.clone().add(V(0, 0, s * .055)))])], paint)
    this.put(o, [A, Bk].flatMap(c => [tor(R - .014, .0155, c)]), rubber); this.put(o, [A, Bk].flatMap(c => [tor(R - .036, .008, c), cyl(.022, .07, c), ...Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 6.283, s = i % 2 ? .022 : -.022, k = a + (i % 4 < 2 ? .5 : -.5); return tube(.0011, V(c.x + Math.cos(k) * .02, c.y + Math.sin(k) * .02, s), V(c.x + Math.cos(a) * (R - .038), c.y + Math.sin(a) * (R - .038), 0)) })]), steel)
    this.put(o, [tube(.0105, seat, V(.262, .92, 0)), tube(.011, V(-.325, .85, 0), bar), tube(.0105, V(-.16, 1.035, .30), V(-.24, 1.05, .27), V(-.315, 1.035, .14), V(-.325, 1.02, 0), V(-.315, 1.035, -.14), V(-.24, 1.05, -.27), V(-.16, 1.035, -.30)), tor(.088, .003, V(.09, .285, .045)), cyl(.03, .06, BB), new THREE.BoxGeometry(.018, .17, .012).rotateZ(.5).translate(.05, .215, .062), new THREE.BoxGeometry(.018, .17, .012).rotateZ(.5).translate(.13, .355, -.062), tube(.007, V(.12, .27, -.04), V(.20, .015, -.15))], steel)
    for (const c of [A, Bk]) this.put(o, [new THREE.TorusGeometry(R + .018, .010, 8, 40, c === A ? 2.0 : 2.5).scale(1, 1, 2.6).rotateZ(c === A ? .75 : .15).translate(c.x, c.y, 0)], paint)
    this.put(o, [new THREE.SphereGeometry(1, 24, 14).scale(.135, .032, .085).translate(.285, .945, 0), new THREE.SphereGeometry(1, 18, 10).scale(.09, .026, .03).translate(.17, .945, 0), ...[-1, 1].map(s => tube(.0155, V(-.225, 1.049, s * .275), V(-.145, 1.032, s * .305)))], skin)
    this.put(o, [new THREE.BoxGeometry(.09, .018, .085).translate(.012, .14, .115), new THREE.BoxGeometry(.09, .018, .085).translate(.168, .43, -.115), tor(.084, .0055, V(.09, .285, .045)), new THREE.SphereGeometry(.045, 16, 12).scale(1.1, 1, 1).translate(-.41, .86, 0)], dark)
    const wire = []; for (let i = 0; i <= 9; i++) { const x = -.42 - i * .034; wire.push(tube(.0018, V(x, .985, -.165), V(x + .02, .775, -.13), V(x + .02, .775, .13), V(x, .985, .165))) } for (let i = 0; i < 6; i++) { const y = .80 + i * .037, k = .13 + i * .007; wire.push(tube(.0018, V(-.41, y, -k), V(-.715, y, -k)), tube(.0018, V(-.41, y, k), V(-.715, y, k)), tube(.0018, V(-.41, y, -k), V(-.41, y, k)), tube(.0018, V(-.715, y, -k), V(-.715, y, k))) } this.put(o, wire, dark)
    this.shade(o, .75, 2.1, .85); o.children.at(-1).rotation.y = Math.PI / 2; const p = spot(.480, 2.18); o.position.copy(p); o.rotation.set(0, -.04, 0); this.stuff.add(o); this.velo = o
  }
  /** a Onewheel, resting on its tail as they do */
  board() {
    const o = new THREE.Group(), b = new THREE.Group(), R = .143, black = this.mat(0x17181a, .55, .1), rubber = this.mat(0x26272a, .78), grip = this.mat(0x1f2022, .97), alu = this.mat(0x8d9296, .32, .9)
    const pts = []; for (let i = 0; i <= 72; i++) { const y = (i / 72 * 2 - 1) * .080, e = Math.abs(y) / .080, cut = [.016, .044].some(g => Math.abs(Math.abs(y) - g) < .0021) ? .0045 : 0; pts.push(new THREE.Vector2(.075 + (R - .075) * (1 - e ** 7) ** .42 - .004 * e * e - (e < .9 ? cut : 0), y)) } this.put(b, [new THREE.LatheGeometry(pts, 72).rotateZ(Math.PI / 2)], rubber); this.put(b, [new THREE.CylinderGeometry(.074, .074, .150, 40).rotateZ(Math.PI / 2)], alu)
    this.put(b, [-1, 1].map(s => new RoundedBoxGeometry(.017, .046, .70, 3, .006).translate(s * .1115, -.012, 0)), alu); this.put(b, [-1, 1].flatMap(s => [new RoundedBoxGeometry(.216, .052, .205, 3, .012).translate(0, -.014, s * .258), new RoundedBoxGeometry(.244, .042, .10, 3, .016).rotateX(s * -.42).translate(0, .004, s * .385)]), black)
    this.put(b, [-1, 1].map(s => new RoundedBoxGeometry(.226, .008, .215, 2, .003).translate(0, .018, s * .252)), grip); const lamp = new THREE.MeshBasicNodeMaterial({ fog: false }); lamp.colorNode = vec3(2.4, 2.5, 2.7); this.put(b, [new THREE.BoxGeometry(.13, .006, .004).rotateX(-.42).translate(0, .010, -.4345)], lamp)
    b.position.y = R; b.rotation.x = -.30; o.add(b); this.shade(o, .75, 1.25, .95); o.position.copy(spot(.584, 1.92)); o.rotation.y = -.95; this.stuff.add(o); this.one = o
  }
  /** the parcel: a carton the size of the wheel, its flaps opened by two hands, and a golden light inside */
  parcel() {
    this.limbs = new THREE.Group(); this.root.add(this.limbs); const o = this.box = new THREE.Group(), T = .006, card = this.mat(0xb98a57, .92), flute = pg.x.add(pg.z).mul(420); card.side = THREE.DoubleSide; card.colorNode = vec3(.46, .285, .145).mul(mx_noise_float(pg.mul(vec3(60, 9, 60))).mul(.10).add(1)).mul(sin(flute).mul(.03).add(1))
    this.gold = uniform(0); const lit = this.mat(0xb98a57, .92); lit.side = THREE.DoubleSide; lit.colorNode = card.colorNode; lit.emissiveNode = vec3(1, .60, .20).mul(smoothstep(.62, 0, abs(pg.x)).mul(1.5).add(.12)).mul(this.gold)
    const wall = (w, h, x, y, z, r) => new THREE.BoxGeometry(w, h, T).rotateY(r).translate(x, y, z); this.put(o, [wall(1, 1, 0, .5, .5, 0), wall(1, 1, 0, .5, -.5, 0), wall(1, 1, .5, .5, 0, Math.PI / 2), wall(1, 1, -.5, .5, 0, Math.PI / 2)], card)
    this.put(o, [new THREE.BoxGeometry(1, T, .22).rotateX(1.0).translate(0, .905, .565), new THREE.BoxGeometry(1, T, .22).rotateX(-1.0).translate(0, .905, -.565)], card)
    this.flaps = [-1, 1].map(s => { const g = new THREE.Group(), q = this.put(g, [new THREE.BoxGeometry(.5, T, 1).translate(-s * .25, 0, 0)], lit), tape = new THREE.MeshStandardNodeMaterial({ color: 0xd8c9a8, roughness: .35, fog: false }); tape.envMap = this.env; this.mats.push(tape); this.put(g, [new THREE.BoxGeometry(.05, T * 1.3, 1.002).translate(-s * .472, 0, 0)], tape); q.receiveShadow = true; g.position.set(s * .5, 1, 0); o.add(g); return g })
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; { const g = c.getContext('2d'); g.fillStyle = '#17120c'; g.textAlign = 'center'; wheelBolt(g, 256, 172, 250, '#17120c'); g.font = '800 82px Title, Roboto, sans-serif'; g.fillText('EUC SHOP', 256, 392); g.lineWidth = 8; g.strokeStyle = '#17120c'; for (const x of [118, 156]) { g.beginPath(); g.moveTo(x, 486); g.lineTo(x, 434); g.moveTo(x - 14, 450); g.lineTo(x, 432); g.lineTo(x + 14, 450); g.stroke() } g.font = '500 32px Roboto, sans-serif'; g.fillText('This side up', 290, 471) }
    const print = new THREE.CanvasTexture(c), ink = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: .9, fog: false }); ink.colorNode = vec3(.03, .022, .015); ink.opacityNode = texture(print, uv()).a.mul(.85); for (const [x, z, r] of [[0, .506, 0], [.506, 0, Math.PI / 2], [-.506, 0, -Math.PI / 2]]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(.9, .9).rotateY(r).translate(x, .5, z), ink); o.add(q) }
    const light = new THREE.MeshBasicNodeMaterial({ fog: false }); light.colorNode = vec3(1, .68, .25).mul(smoothstep(.75, 0, length(pg.xz)).mul(14).add(3)).mul(this.gold); o.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, .30, 0), light))
    const beam = this.beam = new THREE.MeshBasicNodeMaterial(GLOW); beam.colorNode = vec3(1, .72, .34).mul(smoothstep(.5, .12, abs(uv().x.sub(.5))).mul(smoothstep(1, .05, uv().y)).mul(this.gold).mul(.55)); for (const r of [0, 1.05, 2.1]) o.add(new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.7).translate(0, 1.55, 0).rotateY(r), beam))
    const cloth = this.mat(0x15171b, .95); this.arms = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.062, .046, .56, 20, 1, true), cloth); m.castShadow = true; this.limbs.add(m); return m }); this.shade(o, 1.9, 1.7, .9); o.visible = false; this.root.add(o)
  }
  /** the charger on the carpet, its lamp, the lead to the wheel (laid when the wheel stands there) and the one to the wall */
  charger() {
    const o = this.plug = new THREE.Group(), dark = this.mat(0x1b1c1f, .6, .1), b = new THREE.Group(); this.put(b, [new RoundedBoxGeometry(.19, .052, .085, 3, .008).translate(0, .026, 0), ...[-3, -2, -1, 0, 1, 2, 3].map(i => new THREE.BoxGeometry(.004, .004, .07).translate(i * .012 - .03, .053, 0))], dark); b.position.copy(BRICK); b.rotation.y = -.35; o.add(b); this.led = uniform(new THREE.Color())
    const lamp = new THREE.MeshBasicNodeMaterial({ fog: false }); lamp.colorNode = this.led; const q = new THREE.Mesh(new THREE.SphereGeometry(.0065, 14, 10).translate(-.068, .054, .022), lamp); b.add(q); const halo = new THREE.MeshBasicNodeMaterial(GLOW); halo.colorNode = this.led.mul(smoothstep(.5, 0, length(uv().sub(.5))).pow(3).mul(.012)); b.add(new THREE.Mesh(new THREE.PlaneGeometry(.75, .75).rotateX(-Math.PI / 2).translate(-.07, .006, .06), halo)); this.shade(b, .30, .19, .9)
    this.wire = this.put(o, [this.lead([V(0, .5, -1.1), V(.2, .1, -1), BRICK])], dark); this.put(o, [this.lead([V(BRICK.x + .09, .03, BRICK.z), V(BRICK.x + .24, .005, BRICK.z - .10), V(BRICK.x + .10, .005, BRICK.z - .55), V(BRICK.x + .02, .005, BRICK.z - .95), V(BRICK.x - .08, .06, -2.33)])], dark); o.visible = false; this.root.add(o)
  }
  lead(p) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, false, 'centripetal'), 72, .0036, 8) }
  /** the light in the room at t seconds of the night at home: afternoon, sunset, the lamp on, off, moon, dawn, morning */
  hours(t) {
    let i = 0; while (i < DAY.length - 2 && t > DAY[i + 1][0]) i++; const [a, b] = [DAY[i], DAY[i + 1]], k = smooth(a[0], b[0], t), at = n => lerp(a[n], b[n], k), cloud = 1 + .035 * Math.sin(t * 41) * Math.sin(t * 17.3); this.lens.tint.set(at(1) * cloud, at(2) * cloud, at(3) * cloud); this.beamC.value.setRGB(at(4), at(5), at(6))
    const u = t < NIGHT ? t / NIGHT : clamp((t - NIGHT) / (NIGHT_END - NIGHT)), moon = t > NIGHT && t < 3.15; this.ray.value.set(lerp(-.75, .95, moon ? .25 + u * .4 : t < NIGHT ? .35 + u * .6 : (t - 3.15) / 2.6), t < NIGHT ? lerp(.75, .12, u) : moon ? .55 : lerp(.12, .70, (t - 3.15) / 1.9))
  }
  /** beams of light behind the rider, and sparks that float up */
  /** the light that pours out of the open box: a wide soft glow with slow rays, and gold dust that rises */
  shineOut() {
    const o = this.pour = new THREE.Group(), T = this.boxT = uniform(0), p = uv().sub(.5).mul(2), r = length(p), a = atan(p.y, p.x), m = new THREE.MeshBasicNodeMaterial({ ...GLOW, depthTest: false }), fan = (n, v) => smoothstep(.30, 1, sin(a.mul(n).add(T.mul(v))).mul(.5).add(.5)), core = smoothstep(1, 0, r)
    m.colorNode = mix(vec3(1, .42, .07), vec3(1, .80, .42), core.pow(2)).mul(core.pow(4).mul(2.6).add(core.pow(1.6).mul(fan(7, 1.1).mul(.5).add(fan(12, -.8).mul(.4))).mul(.50))).mul(this.gold); const q = this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), m); q.renderOrder = 8; o.add(q)
    const geos = Array.from({ length: 46 }, (_, i) => { const g = new THREE.PlaneGeometry(1, 1), s = new Float32Array(16), R = k => (Math.sin(i * 91.7 + k * 217.3) * 43758.5453 % 1 + 1) % 1; for (let j = 0; j < 4; j++) s.set([R(1), R(2), R(3), R(4)], j * 4); g.setAttribute('seed', new THREE.BufferAttribute(s, 4)); return g.rotateX(-Math.PI / 2 + .6) }), d = new THREE.MeshBasicNodeMaterial(GLOW), S = attribute('seed', 'vec4'), life = fract(S.w.add(T.mul(S.z.mul(.5).add(.45))))
    d.positionNode = pg.mul(S.z.mul(.010).add(.005)).add(vec3(S.x.sub(.5).mul(life.mul(.9).add(.24)), life.mul(.85), S.y.sub(.5).mul(life.mul(.8).add(.4)))); d.colorNode = vec3(1, .74, .32).mul(5).mul(smoothstep(.5, .05, length(uv().sub(.5))).mul(sin(life.mul(Math.PI))).mul(this.gold)); const dust = new THREE.Mesh(mergeGeometries(geos), d); dust.frustumCulled = false; o.add(dust); o.visible = false; this.root.add(o)
  }
  wonder() {
    const o = this.wow = new THREE.Group(); this.time = uniform(0); this.shine = uniform(0); const p = uv().sub(.5).mul(2), r = length(p), a = atan(p.y, p.x), T = this.time
    const fan = (n, v, w) => smoothstep(w, 1, sin(a.mul(n).add(T.mul(v))).mul(.5).add(.5)), m = new THREE.MeshBasicNodeMaterial(GLOW), rays = fan(9, .55, .35).mul(.55).add(fan(14, -.38, .45).mul(.40)).add(fan(5, .21, .2).mul(.35)).add(.16)
    m.colorNode = mix(vec3(1, .86, .56), vec3(1, .52, .16), smoothstep(.05, .8, r)).mul(rays.mul(smoothstep(1, .12, r)).mul(smoothstep(.02, .22, r)).add(smoothstep(.55, 0, r).pow(2).mul(1.3)).mul(this.shine)); const q = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), m); q.position.set(0, 2.02, .77); q.rotation.x = .566; q.scale.setScalar(.69); o.add(q)
    const n = 60, geos = Array.from({ length: n }, (_, i) => { const g = new THREE.PlaneGeometry(1, 1), s = new Float32Array(16), R = k => (Math.sin(i * 127.1 + k * 311.7) * 43758.5453 % 1 + 1) % 1; for (let j = 0; j < 4; j++) s.set([R(1), R(2), R(3), R(4)], j * 4); g.setAttribute('seed', new THREE.BufferAttribute(s, 4)); return g }), dots = new THREE.MeshBasicNodeMaterial(GLOW), S = attribute('seed', 'vec4'), life = fract(S.w.add(T.mul(S.z.mul(.16).add(.14))))
    dots.positionNode = pg.mul(S.z.mul(.022).add(.010)).add(vec3(S.x.sub(.5).mul(2.6).add(sin(T.mul(1.3).add(S.w.mul(30))).mul(.06)), life.mul(2.6).add(.2), S.y.mul(1.9))); dots.colorNode = vec3(1, .80, .42).mul(2.2).mul(smoothstep(.5, .05, length(uv().sub(.5))).mul(sin(life.mul(Math.PI))).mul(sin(T.mul(7).add(S.w.mul(60))).mul(.35).add(.65)).mul(this.shine)); const d = new THREE.Mesh(mergeGeometries(geos), dots); d.frustumCulled = false; o.add(d)
    o.position.set(0, 0, -2.25); o.visible = false; this.root.add(o)
  }
  /** the detailed hands of the food scene help here too */
  wear(hands) { this.hands = hands }
  /** at: 'look' round the room, 'shop' and 'ring' with the phone, 'box', 'wow' */
  stage(at, back) { this.limbs.visible = /box|wow/.test(at); this.box.visible = /box|charge/.test(at); this.pour.visible = at === 'box'; this.lens.glow = 0; this.plug.visible = at === 'charge'; this.laid = false; this.lens.tint.set(1, 1, 1); this.beamC.value.setRGB(0, 0, 0); this.wow.visible = at === 'wow'; this.stuff.visible = at !== 'wow'; this.ball.rotation.y = at === 'wow' ? (.815 - VIEW) * Math.PI * 2 : 0; if (at === 'wow') { this.root.rotation.y = Math.atan2(SUN.x, SUN.z); this.root.updateMatrixWorld(true) } this.dim.value = 1; this.lens.dof = at === 'look' ? .16 : at === 'box' ? .2 : at === 'wow' ? 0 : .42; this.lens.expo = 1.12; if (this.hands) (/box|wow/.test(at) ? this.root : back).add(this.hands.root) }
  /** the wheel w goes to a place in the room */
  set(w, p, yaw = 0, tilt) { w.root.position.copy(p); this.root.localToWorld(w.root.position); w.root.quaternion.setFromAxisAngle(V(0, 1, 0), yaw); if (tilt) w.root.quaternion.premultiply(tilt); w.root.quaternion.premultiply(this.root.quaternion); w.set(0, 0, 0) }
  /** the moving things of a short scene. P: the rider's pose */
  step(at, t, w, P) {
    if (at === 'box') { const z = w.spec.size, W = .36, H = z.height + .07, D = z.length + .10, a = lerp(1.38, 2.45, smooth(0, 1.15, t)), g = smooth(.12, 1.25, t), at0 = V(0, 0, -.98); this.box.scale.set(W, H, D); this.box.position.copy(at0); this.box.rotation.y = 0; this.flaps[0].rotation.z = a; this.flaps[1].rotation.z = -a; this.flaps.forEach(f => f.scale.set(1, 1, 1)); this.gold.value = g * (1 + .07 * Math.sin(t * 13) * Math.sin(t * 5.1)); this.boxT.value = t; this.pour.position.set(0, H * .8, at0.z); this.dim.value = lerp(1, .20, g); this.lens.glow = g; this.set(w, V(0, .02, at0.z)); this.lens.expo = lerp(1.12, .74, g) + 6 * smooth(1.4, 1.75, t) ** 2
      const u = .70, edge = V(-W / 2 + Math.cos(a) * W / 2 * u + Math.sin(a) * .006, H + Math.sin(a) * W / 2 * u - Math.cos(a) * .006, at0.z + D * .10), hand = put('flat', [.04, .42, -.90], [-1, 0, 0], [.040, -.130, .010], V(0, 0, 0)), q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a - Math.PI / 2), el = V(-.25, .98, .06); hand.q.premultiply(q); hand.p.applyQuaternion(q).add(edge); const wr = wristOf(hand), way = el.clone().sub(wr).normalize()
      this.hold(hand, el, wr, way, t) }
    if (at === 'charge') { // the wheel leans on its box and charges, and a night goes by
      const z = w.spec.size, W = .36, H = z.height + .07, D = z.length + .10, Y = .34, back = V(-Math.sin(Y), 0, -Math.cos(Y)), side = V(Math.cos(Y), 0, -Math.sin(Y)), c = V(.02, 0, -1.22), a = .12, gap = z.height * .8 * Math.sin(a) + z.width / 2; t = Math.max(0, t - .4); this.hours(t); this.lens.expo = 1.12; this.gold.value = 0
      this.box.scale.set(W, H, D); this.box.rotation.y = Y + Math.PI / 2; this.box.position.copy(c).addScaledVector(back, gap + W / 2).addScaledVector(side, -.17); this.flaps[0].rotation.z = .10; this.flaps[1].rotation.z = -.17; w.fold(1, 1); this.set(w, c, Y + Math.PI / 2, new THREE.Quaternion().setFromAxisAngle(side, -a))
      if (!this.laid) { this.laid = true; w.root.updateMatrixWorld(true); const from = this.root.localToWorld(c.clone().addScaledVector(back, -1).addScaledVector(side, .07).setY(z.height * .60)), hit = new THREE.Raycaster(from, back.clone().applyQuaternion(this.root.quaternion), 0, 2).intersectObject(w.root)[0], p = hit ? this.root.worldToLocal(hit.point) : c.clone().addScaledVector(back, -z.width / 2).setY(z.height * .60), out = (k, y) => p.clone().addScaledVector(back, -k).setY(y); this.wire.geometry.dispose(); this.wire.geometry = plain(this.lead([p, out(.035, p.y), out(.085, p.y - .06), out(.105, p.y * .45), V(BRICK.x - .165, .010, BRICK.z + .035), V(BRICK.x - .085, .026, BRICK.z + .032)])) }
      const full = smooth(3.6, 3.65, t), dark = 1 / Math.max(.12, this.lens.tint.y); this.led.value.setRGB(lerp(1, .05, full), lerp(.03, 1, full), lerp(.01, .18, full)).multiplyScalar(5 * dark * (full ? 1 : .55 + .45 * Math.sin(t * 9))) }
    if (at === 'wow') { // held up like a treasure: the palms carry it from below, the fingers close behind it, and you look up to it
      const k = 1 - Math.exp(-6.5 * t) * Math.cos(6.5 * t), R = w.spec.tire.radius, H = w.spec.size.height, S = clamp(H / .50, 1, 1.5), c = V(0, lerp(.95, 1.08 + .52 * S, k) + Math.sin(t * 2.1) * .003, -.85 * S), yaw = Math.PI / 2 + .20 * Math.sin(t * .8 + .5), tilt = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), .32); this.time.value = t; this.shine.value = smooth(0, .5, t) * .85; this.dim.value = lerp(1, .20, smooth(0, .5, t)); this.lens.expo = lerp(6, 1.25, smooth(0, .55, t))
      this.set(w, V(0, -H * .485, 0).applyQuaternion(tilt).add(c), yaw, tilt); const A = .72, r = R + .006, sn = Math.sin(A), cs = Math.cos(A), hand = along(put('loose', [.22, .30, -.93], [sn, cs, .10], [.026, -.070, .002], V(-r * sn, c.y - H * .485 + R - r * cs, c.z)), tilt, c)
      const wr = wristOf(hand), el = V(wr.x - .10, wr.y - .34, wr.z + .36), way = el.clone().sub(wr).normalize(); this.hold(hand, el, wr, way, t)
    }
  }
  /** both hands with their sleeves, the right one mirrored */
  hold(hand, el, wr, way, t) { for (const i of [0, 1]) { this.hands.set(i, hand, el, t); const m = this.arms[i]; m.position.copy(wr).addScaledVector(way, .345); m.quaternion.setFromUnitVectors(V(0, 1, 0), way); if (i) { m.position.x *= -1; m.quaternion.y *= -1; m.quaternion.z *= -1 } } }
  look(cam, at, t) {
    const tall = smooth(1.15, .65, cam.aspect); let p, a, f; if (at === 'look') { const u = clamp(t / 4.5), e = u * u * (3 - 2 * u) * .8 + u * .2; p = V(-.24 + .40 * e, 1.22 - .10 * e, -.10 - .10 * e); a = spot(lerp(.480, .565, e), 2.0); a.y = lerp(.62, .34, e); f = lerp(40, 50, tall) } else if (at === 'box') { p = V(.03, 1.46 - .05 * t, -.24 - .05 * t); a = V(0, .44, -1.0); f = lerp(46, 58, tall) } else if (at === 'wait') { const e = smooth(.30, 2.25, t); p = V(0, 1.42, 0); a = spot(lerp(.86, 1.03, e) + t * .006, 2); a.y = 1.18; f = lerp(46, 60, tall) } else if (at === 'charge') { const u = t / 5; p = V(.50 - .22 * u, .66 + .06 * u, .30 - .12 * u); a = V(.05, .33, -1.25); f = lerp(38, 47, tall) } else { const u = 1 - Math.exp(-t * .5); p = V(.09 - .11 * u, 1.12 - .04 * u, .06 - .06 * u); a = V(0, 1.545, -.85); f = lerp(43, 60, tall) }
    cam.position.copy(this.root.localToWorld(p)); cam.up.set(0, 1, 0); cam.lookAt(this.root.localToWorld(a)); cam.fov = f; cam.near = .03; cam.updateProjectionMatrix(); if (at === 'box') this.halo.quaternion.copy(this.root.quaternion).invert().multiply(cam.quaternion)
  }
  /** everything in sight once, while loading */
  warm(on, r) { if (on) this.show(r); else this.hide(); this.box.visible = this.limbs.visible = this.wow.visible = this.plug.visible = this.pour.visible = on }
  /** at: the rider on the track, who stands below */
  show(r) { this.root.position.set(r.x, r.y + UP, r.z); this.root.rotation.y = -r.heading; this.root.updateMatrixWorld(true); for (const m of this.mats) m.envMapRotation.set(0, r.heading - (VIEW - .5) * Math.PI * 2, 0); this.root.visible = true }
  hide() { this.root.visible = false }
}
