// A crash into a car: cracks in the glass, dents in the sheet, and the splinters that fly
import * as THREE from 'three/webgpu'
import * as R from './road.js'
import { Fn, If, attribute, uniform, positionGeometry as pg, normalViewGeometry, normalGeometry as ng, modelViewMatrix, positionLocal, cameraPosition, positionWorld, vec2, vec3, vec4, float, floor, fract, sin, cos, atan, length, mix, smoothstep, step, saturate, max, min, dot, normalize, reflect, fwidth } from 'three/tsl'
const own = (v, k) => uniform(v).onObjectUpdate(({ object }) => object.userData[k])
const toView = v => modelViewMatrix.mul(vec4(v, 0)).xyz   // transformNormalToView would stretch a zero tilt to length 1
const hash = Fn(([n]) => fract(sin(n.mul(12.9898)).mul(43758.5453)))
/** one star of cracks. at: car space xyz, w = size in metres (0 = none). Returns line 0..1, powder 0..1, tilt x, tilt y */
const star = Fn(([at, seed]) => {
  const out = vec4(0).toVar(), N = 31, R = at.w, p = vec2(pg.x.sub(at.x), pg.z.sub(at.z).mul(1.28)), face = step(.25, ng.z.mul(at.z.sign())), r = length(p).add(1e-4), px = fwidth(pg.x).add(fwidth(pg.z)).mul(.7).add(1e-5).toVar()
  If(R.greaterThan(.001).and(r.lessThan(R.mul(1.8))), () => {
    const u = atan(p.y, p.x).div(6.28318).add(.5).mul(N).add(sin(r.mul(17).add(seed)).mul(.05)).add(sin(r.mul(61).add(seed.mul(2))).mul(.018)), i = floor(u), f = u.sub(i), A = i.add(N).mod(N).add(seed).toVar(), B = i.add(N + 1).mod(N).add(seed).toVar(), w = r.mul(6.28318 / N)
    const hA = hash(A), hB = hash(B), o0 = hA.sub(.5).mul(.56), o1 = hB.sub(.5).mul(.56).add(1), far = saturate(r.div(R)), thick = mix(float(.0017), float(.0006), far), line = d => smoothstep(thick.mul(.5), thick.mul(.5).add(px), d).oneMinus().mul(saturate(thick.div(px).mul(1.6))), reach = n => R.mul(mix(float(.35), float(1.8), hash(n.add(41)).pow(1.5)))
    const L0 = line(f.sub(o0).abs().mul(w)).mul(step(r, reach(A))), L1 = line(o1.sub(f).abs().mul(w)).mul(step(r, reach(B))), cell = f.lessThan(o0).select(i.add(N - 1).mod(N).add(seed), f.greaterThan(o1).select(B, A)).toVar()
    const k = r.div(.016).log().div(Math.log(1.30)).add(hash(cell.add(3))).add(hash(cell.add(7)).sub(.5).mul(1.3).mul(f.sub(.5))), ki = floor(k), kf = k.sub(ki), kn = floor(k.add(.5)), ring = line(min(kf, kf.oneMinus()).mul(r).mul(Math.log(1.30))).mul(step(mix(float(.05), float(.80), far), hash(cell.mul(3.7).add(kn.mul(11.3))))).mul(step(r, R))
    const inn = smoothstep(R.mul(1.05), R.mul(.6), r), sag = p.div(R).mul(inn).mul(.10)                     // the pane hangs in like a bowl
    out.assign(vec4(max(max(L0, L1), ring).mul(mix(float(1), float(.55), far)), smoothstep(.055, .012, r), hash(cell.mul(13.1).add(ki.mul(7.7))).sub(.5).mul(.22).mul(inn).add(sag.x), hash(cell.mul(5.3).add(ki.mul(17.9))).sub(.5).mul(.22).mul(inn).add(sag.y)))
  }); return out.mul(face)
})
export function crackGlass(g, lens) { // call at the end of the glass part of skins()
  const c = Fn(() => { const a = star(own(new THREE.Vector4(0, 0, 0, 0), 'c0'), float(3)).toVar(), b = star(own(new THREE.Vector4(0, 0, 0, 0), 'c1'), float(48)), d = star(own(new THREE.Vector4(0, 0, 0, 0), 'c2'), float(95)); return vec4(max(a.x, max(b.x, d.x)), max(a.y, max(b.y, d.y)), a.z.add(b.z).add(d.z), a.w.add(b.w).add(d.w)) })().toVar()
  const white = max(c.x.mul(.80), c.y.mul(.78)).mul(float(1).sub(lens))
  g.colorNode = mix(g.colorNode, vec3(.72, .70, .66), white); g.opacityNode = mix(g.opacityNode, float(.94), white); g.roughnessNode = mix(g.roughnessNode || float(.03), float(.6), white)
  g.normalNode = normalize(normalViewGeometry.add(toView(vec3(c.z, 0, c.w)))); return g
}
/** the same for a car whose windows are painted on its body; glass: where */
export function crackPaint(m, glass) {
  const c = Fn(() => { const a = star(own(new THREE.Vector4(0, 0, 0, 0), 'c0'), float(3)).toVar(), b = star(own(new THREE.Vector4(0, 0, 0, 0), 'c1'), float(48)); return max(max(a.x.mul(.8), a.y.mul(.78)), max(b.x.mul(.8), b.y.mul(.78))) })().mul(glass).toVar()
  m.colorNode = mix(m.colorNode, vec3(.72, .70, .66), c); m.roughnessNode = mix(m.roughnessNode, float(.6), c)
}
/** a dent: moves the sheet in and turns its normal, so sky and sun bend in the paint. d: car space xyz, w = depth in metres */
export function dentPaint(m, isPaint, base = normalViewGeometry) {
  const RAD = .42, d = [own(new THREE.Vector4(0, 0, 0, 0), 'd0'), own(new THREE.Vector4(0, 0, 0, 0), 'd1')], bend = d.map(q => { const v = pg.sub(q.xyz), u = saturate(length(v).div(RAD)); return { drop: u.mul(u).mul(float(3).sub(u.mul(2))).oneMinus().mul(q.w), slope: v.div(length(v).add(1e-3)).mul(u.mul(u.oneMinus()).mul(6 / RAD)).mul(q.w) } })
  m.positionNode = positionLocal.sub(ng.mul(bend[0].drop.add(bend[1].drop)))
  const n = normalize(base.sub(toView(bend[0].slope.add(bend[1].slope).mul(isPaint)))); m.normalNode = n; m.clearcoatNormalNode = n; return m
}
/** flying glass: the whole flight is worked out on the GPU from one clock, the processor only sets the start */
export class Shards {
  constructor(scene, SUN, n = 160) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, 0, -.4, .55, 0, -.25, -.1, 0, .6, .35, 0, .45]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); g.setIndex([0, 2, 1, 1, 2, 3]); g.instanceCount = n
    const a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) { a[i] = Math.random(); b[i] = Math.random() } g.setAttribute('sa', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('sb', new THREE.InstancedBufferAttribute(b, 4))
    const A = attribute('sa', 'vec4'), B = attribute('sb', 'vec4'), U = this.U = { t: uniform(99), at: uniform(new THREE.Vector3()), dir: uniform(new THREE.Vector3()), car: uniform(new THREE.Vector3()), right: uniform(new THREE.Vector3(1, 0, 0)), up: uniform(new THREE.Vector3(0, 1, 0)), floor: uniform(new THREE.Vector4(0, 0, 0, 0)) }
    const m = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false }), size = mix(float(.004), float(.026), A.x.pow(3)), ang = A.y.mul(6.28318), spread = B.x.sqrt()
    const p0 = U.at.add(U.right.mul(cos(ang).mul(spread).mul(.34))).add(U.up.mul(sin(ang).mul(spread).mul(.20))), v0 = U.car.add(U.dir.mul(mix(float(-1.5), float(7), B.y.mul(B.y)))).add(U.right.mul(cos(ang).mul(B.z).mul(4.2))).add(vec3(0, mix(float(.6), float(5.4), A.z), 0)).add(U.up.mul(sin(ang).mul(B.z).mul(2)))
    const y0 = U.floor.x.add(U.floor.y.mul(p0.x.sub(U.at.x))).add(U.floor.z.mul(p0.z.sub(U.at.z))), h = max(p0.y.sub(y0), .05), land = v0.y.add(v0.y.mul(v0.y).add(h.mul(19.62)).sqrt()).div(9.81), t = min(U.t, land), rest = saturate(U.t.sub(land).mul(2.5)), slide = rest.mul(rest.oneMinus().add(1)).mul(.16)
    const pos = p0.add(v0.mul(t)).sub(vec3(0, t.mul(t).mul(4.905), 0)).add(vec3(v0.x, 0, v0.z).mul(slide)), spin = t.mul(mix(float(-38), float(38), B.w)).add(A.w.mul(6.28)).mul(rest.oneMinus()), c = cos(spin), s = sin(spin), tilt = A.w.sub(.5).mul(3).mul(rest.oneMinus()), ct = cos(tilt), st = sin(tilt)
    const turn = v => { const a = vec3(v.x, v.y.mul(c).sub(v.z.mul(s)), v.y.mul(s).add(v.z.mul(c))); return vec3(a.x.mul(ct).sub(a.y.mul(st)), a.x.mul(st).add(a.y.mul(ct)), a.z) }
    m.positionNode = pos.add(turn(pg.mul(size))).add(vec3(0, .006, 0)); const n3 = turn(vec3(0, 1, 0)).toVarying(), look = normalize(positionWorld.sub(cameraPosition)), nf = n3.mul(dot(n3, look).sign().negate()), up = reflect(look, nf), sun = vec3(SUN.x, SUN.y, SUN.z), glint = saturate(dot(up, sun)).pow(180)
    const fres = dot(look, nf).abs().oneMinus().pow(4).mul(.9).add(.10); m.colorNode = mix(vec3(.20, .16, .13), vec3(1.1, .85, .62), smoothstep(-.1, .5, up.y)).mul(fres).add(vec3(1, .78, .5).mul(glint).mul(26)).add(vec3(.05, .07, .065)); m.opacityNode = saturate(fres.add(glint).add(.22)).mul(smoothstep(7, 5.5, U.t)); m.fog = false
    const o = this.o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 22; scene.add(o); this.seen = 4
  }
  /** o: a hit from Ragdoll.glass */
  burst(o) { const c = o.c, K = c.shape || c.K, [az, ay] = K.top[o.seg], [bz, by] = K.top[o.seg + 1], L = Math.hypot(bz - az, by - ay), ny = (bz - az) / L, nz = (ay - by) / L, s = Math.sin(c.h), k = Math.cos(c.h), U = this.U, p = U.at.value.set(c.x + o.x * k - o.z * s, c.y + o.y - o.z * (c.g || 0) + .03, c.z + o.x * s + o.z * k), H = R.height; U.dir.value.set(-s * nz, ny, k * nz); U.right.value.set(k, 0, s); U.up.value.set(-s * ny, -nz, k * ny); U.car.value.set(c.vx, 0, c.vz); U.floor.value.set(H(p.x, p.z), H(p.x + .5, p.z) - H(p.x - .5, p.z), H(p.x, p.z + .5) - H(p.x, p.z - .5), 0); U.t.value = 0 }
  step(dt) { this.U.t.value += dt; this.o.visible = this.U.t.value < 7 || this.seen-- > 0 }   // drawn for a few pictures at the start, so the first crash does not stall
}
