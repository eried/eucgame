// Putting the food into the bag and taking it out again: a few quick pictures, not a polished film. The courier squats behind the bag on the pavement.
// Local space: metres, the bag stands at 0, the rider behind it at +z looks to -z. The lid opens to the left.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry, uv, vec3, float, abs, max, min, length, vec2, mix, smoothstep, step, mx_noise_float, mx_fractal_noise_float, mx_worley_noise_vec2, texture, attribute, fwidth, cross, normalView, cameraViewMatrix, vec4, fract, normalLocal, transformNormalToView, normalize } from 'three/tsl'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { clamp, lerp, smooth, noise } from './util.js'
import { put, between, along, wristOf } from './hands.js'
import { squat } from './rider.js'
import { nameplate } from './courier.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), B = { w: .47, h: .42, d: .37, t: .013, floor: .092 }, col = c => { const q = new THREE.Color(c); return vec3(q.r, q.g, q.b) }
const mesh = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; return q }, plain = g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q }
/** a bumpy surface: h is a height made from a place, k how strong */
const bumpy = (h, k, e = .0022) => { const p = pg, a = h(p), g = vec3(h(p.add(vec3(e, 0, 0))).sub(a), h(p.add(vec3(0, e, 0))).sub(a), h(p.add(vec3(0, 0, e))).sub(a)).div(e).mul(k); return transformNormalToView(normalize(normalLocal.sub(g.sub(normalLocal.mul(g.dot(normalLocal)))))) }
const paint = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

/** the bag with its lid: cloth outside, silver foil inside */
function openBag({ color, ink }, T3, marks) {
  const up = attribute('up', 'float'), high = pg.y.add(up)      // the lid is far from the ground
  const g = new THREE.Group(), T = col(color), fold = mx_noise_float(pg.mul(vec3(9, 5, 9))), W = B.w / 2, D = B.d / 2, flank = smoothstep(.4, .6, abs(normalGeometry.x)), flatTop = smoothstep(.4, .6, abs(normalGeometry.y)), at = mix(mix(pg.xy, pg.zy, flank), pg.xz, flatTop)
  // coarse threads, over and under, with a stronger one every few millimetres
  const px = max(fwidth(at.x), fwidth(at.y)), near = smoothstep(.45, .18, px.div(.0021)), mid = smoothstep(.40, .15, px.div(.0105).mul(2)), th = at.mul(6.283 / .0021), over = th.x.sin().mul(th.y.sin()).mul(near), rip = max(smoothstep(.86, 1, at.x.mul(6.283 / .0105).cos()), smoothstep(.86, 1, at.y.mul(6.283 / .0105).cos())).mul(mid), dent = texture(T3.leatherN, at.mul(2.3)).xy.sub(.5), wv = texture(T3.linenN, at.mul(11)).xy.sub(.5)
  // dirt: dust from the ground up, splashes, dark stains, edges rubbed pale. The lid has its own ground
  const n1 = mx_fractal_noise_float(pg.mul(9).add(4), 3), n2 = mx_fractal_noise_float(pg.mul(38), 3), dots = mx_worley_noise_vec2(at.mul(74)), size = mx_noise_float(at.mul(31)).mul(.5).add(.5), ground = smoothstep(.20, -.02, high.add(n1.mul(.09))), speckle = mx_noise_float(at.mul(420)).mul(.5).add(.5), mud = ground.mul(ground).mul(smoothstep(-.7, .7, n2).mul(.6).add(.25)).mul(speckle.mul(.7).add(.45)), drop = smoothstep(.24, .16, dots.x.div(size.mul(.9).add(.25))).mul(smoothstep(.45, .75, size)).mul(smoothstep(.34, .05, high)), grey = smoothstep(-.6, .9, n1).mul(.30).add(smoothstep(-.4, .9, n2).mul(.20)).mul(speckle.mul(.5).add(.7))
  const corner = smoothstep(.030, .004, abs(abs(pg.x).sub(W)).add(abs(abs(pg.z).sub(D)))), rubbed = corner.mul(.8).add(smoothstep(.030, .0, abs(high.sub(B.h))).mul(.35)).mul(smoothstep(-.25, .5, mx_noise_float(pg.mul(vec3(130, 40, 130))))).clamp(0, 1), streak = smoothstep(.42, .62, mx_noise_float(vec3(at.x.mul(16), at.y.mul(150), 2))).mul(smoothstep(.1, .5, mx_noise_float(at.mul(7)))).mul(.5)
  const soiled = c => mix(mix(mix(c, vec3(.33, .43, .45), rubbed.add(streak).clamp(0, 1).mul(.55)), vec3(.055, .060, .058), grey), vec3(.135, .112, .088), max(mud.mul(.75), drop.mul(.60)).clamp(0, .85)), cloth = soiled(T.mul(over.mul(.10).add(rip.mul(.10)).add(.56)).mul(fold.mul(.16).add(1)))
  const woven = () => { const t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(.01, 1, .02, 0)).xyz)), k = vec2(th.x.cos().mul(th.y.sin()), th.x.sin().mul(th.y.cos())).mul(near.mul(.22)).add(dent.mul(.75)).add(wv.mul(.35)); return normalize(normalView.add(t.mul(k.x)).add(cross(normalView, t).mul(k.y))) }
  const crease = p => abs(mx_noise_float(p.mul(vec3(11, 7, 11)))).add(abs(mx_noise_float(p.mul(vec3(29, 17, 29)).add(3))).mul(.42)).add(abs(mx_noise_float(p.mul(vec3(90, 60, 90)).add(5))).mul(.10)), foil = vec3(.74, .76, .78).mul(crease(pg).mul(.22).add(.80))
  const mat = inside => { const m = new THREE.MeshStandardNodeMaterial(); const spill = smoothstep(.12, .42, mx_fractal_noise_float(pg.mul(13).add(8), 3)), used = foil.mul(mix(vec3(1), vec3(.58, .49, .38), spill.mul(.8))); m.colorNode = mix(cloth, used, inside); m.metalnessNode = inside.mul(.72).mul(float(1).sub(spill.mul(.5))); m.roughnessNode = mix(float(.80).add(mud.mul(.14)), float(.36).add(spill.mul(.25)), inside); m.normalNode = mix(woven(), bumpy(crease, inside.mul(.0125)), inside); return m }
  const ring = (w, d, r) => { const s = new THREE.Shape(); s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d); s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d); return s }
  const sleeve = (h, t = B.t) => { const s = ring(W, D, .035), i = ring(W - t, D - t, .025); s.holes.push(new THREE.Path(i.getPoints(8).reverse())); return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2) }
  const edge = (x, z) => { const q = vec2(abs(x).sub(W - .035), abs(z).sub(D - .035)); return length(max(q, 0)).add(min(max(q.x, q.y), 0)).sub(.035) }, within = step(edge(pg.x, pg.z), -B.t * .6), slab = (y, h, r = .035) => new THREE.ExtrudeGeometry(ring(W, D, r), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, y, 0)
  g.add(mesh(mergeGeometries([plain(sleeve(B.h)), plain(slab(0, .012).scale(.97, 1, .97)), plain(slab(B.floor - .012, .012).scale(.955, 1, .945))]), mat(within)))
  const black = new THREE.MeshStandardNodeMaterial({ roughness: .85 }), loop = (y, r) => { const a = W + .003, d = D + .003, q = .03, p = [[-a + q, -d], [a - q, -d], [a, -d + q], [a, d - q], [a - q, d], [-a + q, d], [-a, d - q], [-a, -d + q]].map(([x, z]) => V(x, y, z)); return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p, true, 'catmullrom', .2), 90, r, 6, true) }
  black.colorNode = mix(vec3(.010, .011, .012).mul(over.mul(.3).add(1)), vec3(.12, .10, .08), smoothstep(-.1, .6, n2).mul(.30).add(mud.mul(.5)))
  g.add(mesh(mergeGeometries([loop(B.h - .003, .0055), loop(.03, .004), new THREE.BoxGeometry(.03, B.h - .10, .004).translate(-.12, B.h / 2, D + .004), new THREE.BoxGeometry(.03, B.h - .10, .004).translate(.12, B.h / 2, D + .004)].map(plain)), black))
  const word = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: .55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); word.colorNode = soiled(col(ink).mul(.60)); word.opacityNode = texture(marks, uv()).a.mul(smoothstep(.80, .62, mx_noise_float(at.mul(190)).mul(.7).add(n2.mul(.45)))); word.normalNode = woven(); const label = mesh(nameplate(.27).rotateY(Math.PI).translate(0, .205, -D - .002), word); label.castShadow = false; g.add(label)
  // the lid turns about its left edge
  const lid = new THREE.Group(); lid.position.set(-W, B.h, 0); g.add(lid); const top = mergeGeometries([plain(sleeve(.040)), plain(slab(.034, .012))]).translate(W, .003, 0), low = step(pg.y, .036).mul(step(edge(pg.x.sub(W), pg.z), -B.t * .6)); lid.add(mesh(top, mat(low)))
  lid.add(mesh(mergeGeometries([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.076, .044], [-.070, .070], [-.052, .084], [0, .087], [.052, .084], [.070, .070], [.076, .044]].map(([x, y]) => V(W + x, y, 0))), 40, .0058, 9), new THREE.CylinderGeometry(.0088, .0088, .088, 14).rotateZ(Math.PI / 2).translate(W, .0855, 0), new THREE.BoxGeometry(.012, .010, .05).translate(2 * W + .006, .012, 0)].map(plain)), black)); for (const [o, y] of [[g, 0], [lid, B.h]]) for (const m of o.children) if (m.isMesh) m.geometry.setAttribute('up', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(y), 1)); g.userData.lid = lid; return g
}

/** brown paper with a folded top, two paper handles and the receipt stapled on */
function paperBag() {
  const g = new THREE.Group(), W = .235, H = .275, D = .145, box = new THREE.BoxGeometry(W, H, D, 26, 30, 16).translate(0, H / 2, 0), p = box.attributes.position
  for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const u = y / H, pinch = smooth(.62, .97, u), side = Math.abs(x) / (W / 2); z *= 1 - pinch * .86; x *= 1 + .02 * Math.sin(u * 3); if (side > .98) x -= Math.sign(x) * (1 - Math.abs(z) / (D / 2 * (1 - pinch * .86) + 1e-4)) * .020 * smooth(.15, .9, u)
    const n = (noise(x * 38 + 7, y * 31 + z * 23) - .5) * .008 + (noise(x * 90, y * 80 + z * 70 + 9) - .5) * .003; p.setXYZ(i, x + n * (side > .98 ? 1 : .3), y, z + n * (Math.abs(z) > .01 ? Math.sign(z) : 1)) } box.computeVertexNormals()
  const kraft = new THREE.MeshStandardNodeMaterial({ roughness: .86, side: THREE.DoubleSide }), fibre = mx_noise_float(pg.mul(vec3(260, 38, 260))).mul(.5).add(.5), crush = p => abs(mx_noise_float(p.mul(vec3(15, 10, 15)))).pow(.55).add(abs(mx_noise_float(p.mul(46))).pow(.7).mul(.28)); kraft.colorNode = vec3(.47, .315, .175).mul(fibre.mul(.16).add(.90)).mul(crush(pg).mul(.16).add(.90)).mul(mix(vec3(1), vec3(.50, .40, .28), smoothstep(.05, .45, mx_fractal_noise_float(pg.mul(vec3(17, 13, 17)).add(6), 3)).mul(smoothstep(H * .75, 0, pg.y)).mul(.75))).mul(mx_fractal_noise_float(pg.mul(24), 3).mul(.14).add(1)); kraft.normalNode = bumpy(crush, .0034)
  const handle = z => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-.054, H - .015, z), V(-.053, H + .030, z * .8), V(-.044, H + .058, z * .3), V(0, H + .063, z * .2), V(.044, H + .058, z * .3), V(.053, H + .030, z * .8), V(.054, H - .015, z)]), 40, .0032, 7)
  g.add(mesh(mergeGeometries([plain(box), plain(new THREE.BoxGeometry(W * 1.0, .020, .020).translate(0, H - .008, 0)), plain(handle(.012)), plain(handle(-.012))]), kraft))
  const print = name => (q, w, h) => { q.fillStyle = '#f3f1ea'; q.fillRect(0, 0, w, h); q.fillStyle = '#15161a'; q.textAlign = 'center'; q.font = '850 34px Title, Roboto, sans-serif'; q.fillText(name, w / 2, 58, 228); q.font = '400 20px Roboto, Arial, sans-serif'; q.fillText('Order 1' + (name.length * 37 % 90 + 10), w / 2, 92); for (let i = 0; i < 8; i++) { q.fillStyle = '#7c7f86'; q.fillRect(26, 122 + i * 21, 86 + (i * 53) % 74, 6); q.fillRect(192, 122 + i * 21, 36, 6) } q.fillStyle = '#15161a'; for (let i = 0; i < 38; i++) q.fillRect(30 + i * 5.2, 308, (i * 7) % 3 + 1.3, 46) }, t = paint(256, 380, print('')), slip = new THREE.MeshStandardNodeMaterial({ roughness: .7, side: THREE.DoubleSide }); slip.colorNode = texture(t, uv()).rgb.mul(.82)
  const s = new THREE.PlaneGeometry(.078, .115, 8, 10), q = s.attributes.position; for (let i = 0; i < q.count; i++) q.setZ(i, .006 * Math.sin(q.getY(i) * 28 + 1) ** 2 + .003); g.add(mesh(s.rotateY(Math.PI).rotateZ(.05).translate(.03, H * .50, -D / 2 - .004), slip)); 
  /** for: whose bag it is, k: how big. One bag serves all shops: building a new one in the middle of a ride takes half a second */
  let now = ''; g.userData.for = (name, k) => { g.scale.setScalar(k); Object.assign(g.userData, { h: H * k, w: W * k, grip: (H + .061) * k }); if (name !== now) { print(now = name)(t.image.getContext('2d'), 256, 380); t.needsUpdate = true } return g }; return g
}
/** a flat box, 30 cm */
function pizzaBox(marks, i) {
  const g = new THREE.Group(), S = .300, H = .042, box = new RoundedBoxGeometry(S, H, S, 2, .0035).translate(0, H / 2, 0), m = new THREE.MeshStandardNodeMaterial({ roughness: .78 }), flute = fract(pg.x.add(pg.z).mul(170)).sub(.5).abs().mul(2), side = smoothstep(.75, .5, abs(normalGeometry.y)), seam = smoothstep(.0016, .0006, abs(pg.y.sub(H * .72))).mul(side)
  m.colorNode = mix(vec3(.62, .57, .48), vec3(.50, .37, .235).mul(flute.mul(.10).add(.92)), side).mul(mx_noise_float(pg.mul(vec3(190, 30, 190))).mul(.05).add(1)).mul(seam.mul(-.72).add(1)).mul(mix(vec3(1), vec3(.62, .50, .36), smoothstep(.10, .34, mx_fractal_noise_float(pg.mul(15).add(i * 7), 3)).mul(.55))); g.add(mesh(box, m))
  const top = new THREE.MeshStandardNodeMaterial({ roughness: .62 }); top.colorNode = texture(marks, vec2(uv().x.mul(.5).add(.5), uv().y)).rgb.mul(.86).mul(mix(vec3(1), vec3(.66, .52, .36), smoothstep(.08, .50, mx_fractal_noise_float(pg.mul(12).add(i * 5 + 2), 3)).mul(.5))).mul(mx_fractal_noise_float(pg.mul(60), 2).mul(.10).add(1)); top.normalNode = bumpy(p => mx_noise_float(p.mul(vec3(22, 1, 22))).add(mx_noise_float(p.mul(vec3(70, 1, 70))).mul(.25)), .0016)
  g.add(mesh(new THREE.PlaneGeometry(S - .012, S - .012).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, H + .0006, 0), top)); g.userData = { h: H, w: S, flat: true }; return g
}
/** two paper cups in a cardboard tray */
function cups() {
  const g = new THREE.Group(), kraft = new THREE.MeshStandardNodeMaterial({ roughness: .9 }); kraft.colorNode = vec3(.40, .33, .27).mul(mx_noise_float(pg.mul(210)).mul(.16).add(.95)); g.add(mesh(new RoundedBoxGeometry(.21, .040, .115, 3, .012).translate(0, .020, 0), kraft))
  const paper = new THREE.MeshStandardNodeMaterial({ roughness: .55 }), band = smoothstep(.050, .052, pg.y).mul(smoothstep(.104, .102, pg.y)); paper.colorNode = mix(vec3(.78, .76, .72), vec3(.36, .235, .14).mul(fract(pg.y.mul(1).add(pg.x.atan(pg.z).mul(14))).sub(.5).abs().mul(.35).add(.85)), band); const lid = new THREE.MeshStandardNodeMaterial({ color: 0x17181a, roughness: .35 })
  for (const s of [-1, 1]) { const a = mesh(new THREE.CylinderGeometry(.041, .029, .125, 40).translate(0, .070, 0), paper), b = mesh(mergeGeometries([plain(new THREE.CylinderGeometry(.0425, .0435, .008, 40).translate(0, .135, 0)), plain(new THREE.CylinderGeometry(.034, .037, .010, 40).translate(0, .143, 0))]), lid); a.position.x = b.position.x = s * .052; g.add(a, b) } g.userData = { h: .148, w: .21 }; return g
}

/** how it is filmed. short: three clips that begin and end in the middle of a movement, about a second and a half. above: one steady look down into the bag. cuts: lid, food, lid, each from its own side. inside: the camera lies in the bag and looks up */
export const STYLES = ['short', 'above', 'cuts', 'inside']
const OPEN = .50, SHUT = .46, UP = new THREE.Vector3(0, 0, 1), path = (a, b, c, u) => { const v = 1 - u; return V(v * v * a.x + 2 * u * v * b.x + u * u * c.x, v * v * a.y + 2 * u * v * b.y + u * u * c.y, v * v * a.z + 2 * u * v * b.z + u * u * c.z) }, turn = a => new THREE.Quaternion().setFromAxisAngle(UP, a), mirror = v => V(-v.x, v.y, v.z)
// where the hands belong: on the handle of the lid, on the back rim, at the side of a box, on the paper handles, and nowhere special. Left hand; the right one is its mirror image
const HOOK = [.021, -.088, .003], LID = put('hook', [0, -.45, -.89], [0, -.89, .45], HOOK, V(0, B.h + .0875, 0)), RIM = put('rim', [.10, -.30, -.95], [0, -.95, .30], [.020, -.098, .006], V(-.10, B.h + .009, B.d / 2 - .004)), IDLE = put('loose', [.30, -.70, -.62], [.90, .20, .30], [0, -.05, 0], V(-.25, .60, .26))
const SIDE = (w, h) => put('flat', [-.08, -.92, -.38], [1, -.08, 0], [.036, -.140, .010], V(-w / 2, h > .1 ? .055 : h * .5, -.055)), STRAP = b => put(b, [0, -.55, -.84], [0, -.84, .55], HOOK, V(0, 0, 0))
const moved = (a, x, y, z) => ({ ...a, p: a.p.clone().add(V(x, y, z)) })
export class Handover {
  constructor(scene, company, T, marks) { this.root = new THREE.Group(); this.root.visible = false; scene.add(this.root); this.bag = openBag(company, T, marks); this.root.add(this.bag); this.items = []; this.on = false; this.cups = cups(); this.boxes = [0, 1, 2].map(i => pizzaBox(marks, i)); this.paper = paperBag(); this.all = [this.cups, ...this.boxes, this.paper]; for (const o of this.all) { o.visible = false; this.root.add(o) } }
  wear(hands) { this.hands = hands; this.root.add(hands.root); hands.set(0, IDLE, V(-.3, .8, .4)); hands.set(1, IDLE, V(-.3, .8, .4)) }
  /** the things of an order */
  made(food, from) { return food === 'coffee' ? [this.cups] : food === 'pizza' || food === 'pizzas' ? this.boxes.slice(0, food === 'pizza' ? 1 : 3) : [this.paper.userData.for(from.name, food === 'burger' ? .82 : food === 'hotdogs' ? .88 : 1)] }
  /** one of everything in sight, so the graphics card knows it all before the first scene */
  warm(on) { this.root.visible = on; for (const o of this.all) o.visible = on }
  /** out: false puts the food in, true takes it out. at: { x, y, z, h } on the ground, h: which way the rider looks */
  play({ food, from, out = false, style = 'cuts', at }) {
    for (const o of this.items) o.visible = false; this.items = this.made(food, from)
    this.root.position.set(at.x, at.y, at.z); this.root.rotation.set(0, -at.h, 0); this.root.updateMatrixWorld(true); this.out = out; this.style = style; this.t = 0; this.each = this.items.length > 1 ? .66 : 1.12; this.end = OPEN + this.items.length * this.each + SHUT; this.on = this.root.visible = true; this.shot = -1; this.floor = this.items.map((o, i) => B.floor + .002 + this.items.slice(0, i).reduce((s, q) => s + q.userData.h + .001, 0)); this.strap = !!this.items[0].userData.grip; this.clips = style === 'short' ? this.cut() : null; this.c = 0; this.clip = -1; this.step(0); return this.clips ? this.clips.reduce((s, q) => s + q.secs, 0) : this.end
  }
  /** the clips of the short scene: a to b in the time of the whole one, in secs. Of several boxes you see one */
  cut() { const n = this.items.length, b = OPEN + (this.out ? 0 : n - 1) * this.each, z = this.end - SHUT; return [{ a: .10, b: .38, secs: .40 }, { a: b + this.each * (this.out ? .20 : .24), b: b + this.each * (this.out ? .84 : .82), secs: .72 }, { a: z + .06, b: z + .42, secs: .44 }] }
  stop() { this.on = this.root.visible = false; for (const o of this.items) o.visible = false }
  /** where thing j is, u: 0 in the bag, 1 away at the rider's side */
  spot(j, u) { const n = this.items.length, rest = V((j % 2 ? 1 : -1) * .006 * (n > 1), this.floor[j], (j % 3 - 1) * .005); return u <= 0 ? rest : this.strap ? path(rest, V(.02, .74, .02), V(.44, .44, .06), u) : path(rest, V(0, .78, .02), V(.47, .66, .12), u) }
  /** true while it runs */
  /** how much light is let in: each scene comes out of black and goes back into it */
  get light() { const all = this.clips ? this.clips.reduce((s, q) => s + q.secs, 0) : this.end, t = this.clips ? this.c : this.t; return smooth(0, .3, t) * smooth(all, all - .28, t) }
  step(dt) {
    if (!this.on) return false; if (this.clips) { let c = this.c += dt, i = 0; while (i < 2 && c >= this.clips[i].secs) c -= this.clips[i++].secs; const q = this.clips[i], u = c / q.secs; if (u >= 1) { this.stop(); return false } if (i !== this.clip) { this.clip = i; this.lean = this.bow = undefined } this.t = q.a + (q.b - q.a) * u; dt = 0 }
    const t = this.t += dt, n = this.items.length, k = clamp(Math.floor((t - OPEN) / this.each), 0, n - 1), u = clamp((t - OPEN - k * this.each) / this.each), late = t - (this.end - SHUT), W = B.w / 2, q0 = this.items[0].userData; this.k = k
    const a = Math.min(smooth(.04, OPEN - .04, t), 1 - smooth(.02, SHUT - .10, late)) * 3.55; this.bag.userData.lid.rotation.z = a
    let L = this.strap ? RIM : IDLE, R = IDLE
    for (let i = 0; i < n; i++) { const j = this.out ? n - 1 - i : i, o = this.items[j], q = o.userData; let c = 0, at, seen = true, held = false
      if (!this.out) { if (i < k || late > 0) at = this.spot(j, 0); else if (i > k) { at = this.spot(j, 1); seen = false } else { const drop = q.flat ? .085 : .012, e = 1 - smooth(0, .64, u), rest = this.spot(j, 0), hi = V(rest.x, rest.y + drop, rest.z); held = u < .64; at = held ? path(hi, this.strap ? V(.02, .74, .02) : V(0, .78, .02), this.spot(j, 1), e) : V(rest.x, Math.max(rest.y, hi.y - 9.81 * .5 * ((u - .64) * this.each) ** 2 * 1.4), rest.z) } }
      else if (i < k) { at = this.spot(j, 1); seen = false } else if (i > k || t < OPEN) at = this.spot(j, 0); else { held = u > .30; at = this.spot(j, smooth(.34, 1, u)); seen = late <= 0 || this.strap }
      o.visible = seen; o.position.copy(at); o.rotation.set(0, q.flat ? (j - 1) * .03 : -.05, held && this.strap ? Math.sin(t * 9) * .035 : 0)
      if (i !== k) continue
      // the hands go with it, let go, and fetch the next one
      const holding = (s, x = 0) => this.strap ? moved(along({ ...STRAP('hook') }, turn(-o.rotation.z), V(0, 0, 0)), -at.x + q.grip * Math.sin(o.rotation.z), at.y + q.grip * Math.cos(o.rotation.z), at.z) : moved(SIDE(q.w + x, q.h), -s * at.x, at.y, at.z), next = i < n - 1 && this.spot(this.out ? j - 1 : j + 1, 1), at1 = (s, p) => moved(SIDE(q.w, q.h), -s * p.x, p.y, p.z)
      const free = s => { if (this.strap) { const h = holding(s); if (!this.out) { const o1 = { ...h, b: STRAP('open').b }; return u < .64 ? h : u < .76 ? between(h, o1, smooth(.64, .75, u)) : between(o1, moved(o1, -.10, .30, .06), smooth(.76, 1, u)) } const o1 = { ...h, b: STRAP('open').b }, far = moved(o1, -.10, .30, .06); return u < .20 ? between(far, o1, smooth(-.15, .20, u)) : between(o1, h, smooth(.20, .32, u)) }
        const h = holding(s), wide = holding(s, .026); if (!this.out) return u < .64 ? h : u < .74 ? between(h, wide, smooth(.64, .73, u)) : between(moved(wide, 0, .36 * smooth(.74, .92, u), .04 * smooth(.74, .92, u)), next ? at1(s, next) : IDLE, smooth(.86, 1, u))
        const from = i ? at1(s, this.spot(j + 1, 1)) : IDLE, over = moved(wide, 0, .36 * (1 - smooth(.06, .24, u)), .04); return u < .24 ? between(from, over, smooth(0, .12, u)) : between(moved(wide, 0, 0, .04 * (1 - smooth(.22, .30, u))), h, smooth(.24, .32, u)) }
      const done = late > 0 ? smooth(0, .12, late) : 0, soon = t < OPEN ? (this.out ? 1 : 0) : 0; R = between(free(1), this.strap && this.out ? free(1) : IDLE, Math.max(done, soon)); if (!this.strap) L = between(free(-1), IDLE, Math.max(done, t < OPEN ? 1 : 0)) }
    if (a < 2.3 && (t < OPEN || late > 0)) { const r = turn(a), pin = V(-W, B.h, 0); L = between(along(LID, r, pin), L, smooth(1.25, 2.1, a)) }
    this.L = L; this.R = R; this.bag.scale.y = late > SHUT - .14 ? 1 - .02 * Math.sin(Math.PI * clamp((late - SHUT + .14) / .14)) : 1
    if (t >= this.end) { this.stop(); return false } return true
  }
  /** puts the body behind the bag, the arms where the hands are */
  pose(P) {
    const l = wristOf(this.L), r = mirror(wristOf(this.R)), low = Math.min(l.y, r.y); this.bow = lerp(this.bow ?? .5, lerp(.35, 1, smooth(.80, .30, low)), .35)
    const rim = { x: B.w / 2 - B.t - .055, y: B.h, z: B.d / 2 - B.t - .055 }, sit = lean => { squat(P, { R: r, L: l, bow: this.bow, lean, t: this.t, rim }); this.gap = [P.p[6].distanceTo(l), P.p[4].distanceTo(r)]; return Math.max(0, Math.max(...this.gap) - .2625) * 10 + (low < B.h + .1 ? Math.max(0, -Math.min(...P.room || [0])) : 0) + lean * .012 }
    let want = 0, cost = 9; const turn = P.turn && [...P.turn]; for (let q = 0; q <= 1.41; q += .1) { if (turn) P.turn = [...turn]; const c = sit(q); if (c < cost) { cost = c; want = q } } if (turn) P.turn = [...turn]; this.lean = this.t < .02 ? want : lerp(this.lean ?? want, want, .5); sit(this.lean)      // as far over the bag as the arms need, sleeves off its edge
    this.hands.set(0, this.L, P.p[6], this.t); this.hands.set(1, this.R, mirror(P.p[4]), this.t)
    const q = this.root.quaternion, o = this.root.position; for (let i = 0; i < P.p.length; i++) { P.p[i].applyQuaternion(q).add(o); P.q[i].premultiply(q) }
  }
  /** the camera; true when the picture jumps to another side */
  look(cam) {
    const t = this.t, late = t > this.end - SHUT, tall = smooth(1.15, .65, cam.aspect), low = [V(.62, .60, -.98), V(-.02, .40, .05), 38], high = [V(.20, 1.10, -.60), V(0, .27, .02), 40], from = [V(-.72, .84, -.72), V(.02, .34, .04), 38]; let s, i
    const u = (t - OPEN - this.k * this.each) / this.each, in1 = this.style === 'inside' && (this.out ? this.k === this.items.length - 1 && t > OPEN + this.k * this.each && u > .30 && !late : this.k === 0 && u < .70)      // until the food lies on the lens
    if (in1) { s = [V(.03, B.floor + .018, -.02), V(0, 1, .05), 92]; i = 0 } else if (this.clips) { i = this.clip; s = [[V(.46, .72, -.66), V(-.05, .43, .04), 34], this.strap || !(this.items[0].userData.flat) ? [V(.16, .88, -.44), V(.02, .34, .02), 38] : [V(-.30, .96, -.52), V(.01, .33, .03), 40], [V(-.34, .60, -.80), V(.0, .33, .0), 34]][i] } else if (this.style === 'above') { s = high; i = 0 } else if (t < OPEN) { s = low; i = 0 } else if (late) { s = low; i = 9 } else { i = 1 + this.k; s = this.k % 2 ? from : high }
    const jump = i !== this.shot; this.shot = i; const p = s[0].clone(), a = s[1].clone(), sway = .008; p.x += (noise(t * 1.3, 2) - .5) * sway * 2; p.y += (noise(t * 1.1, 5) - .5) * sway; if (!in1) p.sub(a).multiplyScalar(1 - .05 * t / this.end + tall * .46).add(a)
    cam.position.copy(this.root.localToWorld(p)); cam.up.set(0, 1, 0); if (in1) cam.up.set(0, 0, 1).applyQuaternion(this.root.quaternion).negate(); cam.lookAt(this.root.localToWorld(a)); cam.fov = s[2]; cam.near = .012; cam.updateProjectionMatrix(); return jump
  }
}
