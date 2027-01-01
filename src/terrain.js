// Land, road surface, lake and far mountains.
import * as THREE from 'three/webgpu'
import { atan, fwidth, output, Fn, floor, float, vec2, vec3, vec4, uv, attribute, texture, positionWorld, normalWorld, normalLocal, normalGeometry, cameraViewMatrix, cameraPosition, normalize, dot, pow, max, min, mix, smoothstep, saturate, abs, fract, step, time, varying, length, sin, cos, reflect, pmremTexture, normalView, sign, If, mat3, dFdx, dFdy, log2, exp, Loop, uniformArray, renderGroup } from 'three/tsl'
import * as R from './road.js'
import { clamp, smooth, noise, fbm } from './util.js'
import { STATIC, sunDir, hazeColor } from './sky.js'
import { BENDS } from './roadside.js'
import { nearest, lampLight } from './lamps.js'
import { onSquare } from './oldtown.js'
import { LandMaterial } from './leaf.js'
import { pack } from './pieces.js'
import { paintAt, paintSheet, COLS, ROWS, WIDE, LONG } from './racepaint.js'

/** what stands on the ground right now: p = x, z, sin and cos of its heading; b = half width, half length, height, how dark the ground under it gets */
export const shades = { n: 10, p: Array.from({ length: 10 }, () => new THREE.Vector4(0, 1e6, 0, 1)), b: Array.from({ length: 10 }, () => new THREE.Vector4(.1, .1, 0, 0)), set(i, x, z, h, hw, hl, high, dark) { this.p[i].set(x, z, Math.sin(h), Math.cos(h)); this.b[i].set(hw, hl, high, dark) } }
let UP = null, UB = null
/** x: sky light left under cars, wheels and bodies. y: sun left behind a car too far away for the small shadow map */
const under = sunToo => Fn(() => { UP ||= uniformArray(shades.p, 'vec4').setGroup(renderGroup); UB ||= uniformArray(shades.b, 'vec4').setGroup(renderGroup)      // one table for all, sent once a pass and not once an object
  const o = vec2(1).toVar(), away = length(positionWorld.sub(cameraPosition)).toVar(), far = smoothstep(33, 39, away)
  If(away.lessThan(sunToo ? 260 : 90), () => { Loop(shades.n, ({ i }) => { const p = UP.element(i), b = UB.element(i), d = positionWorld.xz.sub(p.xy).toVar()
    If(dot(d, d).lessThan(150), () => {
      const x = d.x.mul(p.w).add(d.y.mul(p.z)), z = d.y.mul(p.w).sub(d.x.mul(p.z)), q = abs(vec2(x, z)).sub(b.xy), e = length(max(q, 0)).add(min(max(q.x, q.y), 0))
      o.x.assign(o.x.mul(smoothstep(.45, -.25, e).mul(b.w).oneMinus()))
      if (!sunToo) return
      const lx = sunDir.x.mul(p.w).add(sunDir.z.mul(p.z)).div(sunDir.y).add(1e-4), lz = sunDir.z.mul(p.w).sub(sunDir.x.mul(p.z)).div(sunDir.y).add(1e-4)
      const a0 = b.x.negate().sub(x).div(lx), a1 = b.x.sub(x).div(lx), c0 = b.y.negate().sub(z).div(lz), c1 = b.y.sub(z).div(lz)
      const t0 = max(max(min(a0, a1), min(c0, c1)), .2), t1 = min(min(max(a0, a1), max(c0, c1)), b.z)
      o.y.assign(o.y.mul(smoothstep(0, .15, t1.sub(t0)).mul(far).oneMinus()))
    }) }) })
  return o })().toVar()

const toView = n => cameraViewMatrix.transformDirection(n)
const nrm = (t, p, k) => texture(t, p).xy.mul(2).sub(1).mul(k)

/** small tiling noise picture, cheaper than noise in the shader */
export function noiseTexture(size = 256) {
  const d = new Uint8Array(size * size * 4), w = (x, y, f, o) => { // wrap by blending
    const u = x / size, v = y / size, n = (a, b) => fbm(a * f + o, b * f + o * 1.7, 4)
    return n(u, v) * (1 - u) * (1 - v) + n(u - 1, v) * u * (1 - v) + n(u, v - 1) * (1 - u) * v + n(u - 1, v - 1) * u * v
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4;[[5, 11], [9, 47], [22, 83], [40, 5]].forEach(([f, o], k) => { d[i + k] = clamp((w(x, y, f, o) - .5) * 1.7 + .5) * 255 }) }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true
  return t
}

export async function loadGround(load, sharp = 1) {
  const names = ['road', 'crack', 'gravel', 'straw', 'floor', 'rock', 'sand'], T = { noise: noiseTexture() }
  await Promise.all(names.flatMap(n => [load(`assets/tex/${n}_d.avif`, true).then(t => T[n + 'D'] = t), load(`assets/tex/${n}_n.avif`).then(t => T[n + 'N'] = t)]))
  for (const k in T) if (k !== 'noise') { T[k].wrapS = T[k].wrapT = THREE.RepeatWrapping; T[k].anisotropy = (/road|crack/.test(k) ? 16 : 8) * sharp }
  T.fine = sharp === 1; if (!T.fine) T.noise.anisotropy = 1; return T   // fine: this device can afford the close-up detail
}

/** a sampler for use inside a branch: fine devices get the true slopes, phones one mip level (explicit slopes are slow there) */
const inside = (T, gx, gy) => { if (T.fine) return (t, u, kx, ky = kx, turn) => { const k = vec2(kx, ky), g = v => (turn ? v.yx : v).mul(k); return texture(t, u).grad(g(gx), g(gy)) }
  const l = log2(length(gx).mul(length(gy)).max(1e-12)).mul(.5).toVar(); return (t, u, kx) => texture(t, u).level(l.add(Math.log2(Math.abs(kx) * t.image.width)).max(0)) }

/** gravel in two stone sizes, half drowned in fine dust; only worked out where on > 0. h: how high the stones stand, 0 to 1 */
const gravelLook = (T, p, on) => {
  const all = Fn(() => {
    const C = vec3(.25, .2, .14).toVar(), D = vec3(0).toVar(), gx = dFdx(p).toVar(), gy = dFdy(p).toVar(), pic = inside(T, gx, gy), nor = (t, u, k, f) => pic(t, u, k).xy.mul(2).sub(1).mul(f)   // slopes are taken outside the branch
    If(on.greaterThan(.002), () => {
      const a = pic(T.gravelD, p.mul(1 / 1.7), 1 / 1.7).rgb, m = pic(T.noise, p.mul(1 / 17), 1 / 17), t = pic(T.noise, p.mul(1 / 4.3), 1 / 4.3); let c = a, n = nor(T.gravelN, p.mul(1 / 1.7), 1 / 1.7, 1.35)
      if (T.fine) { const w = smoothstep(.44, .56, t.r), u = p.yx.mul(vec2(1 / 3.4, -1 / 3.4)).add(.31), g = (x, f) => texture(x, u).grad(gx.yx.mul(vec2(1 / 3.4, -1 / 3.4)), gy.yx.mul(vec2(1 / 3.4, -1 / 3.4))); c = mix(a, g(T.gravelD).rgb, w); n = mix(n, g(T.gravelN).xy.mul(2).sub(1).mul(1.7).yx, w) }
      const h = c.g.mul(.72).clamp(0, 1), dust = smoothstep(.36, .66, t.g.mul(.62).add(pic(T.noise, p.mul(1 / 1.1), 1 / 1.1).r.mul(.38))).mul(.62), up = smoothstep(-.14, .20, h.sub(dust.mul(.62))) /* the small stones still show through the dust: heaps of sharp ones lay between smears of mud */
      const tone = mix(vec3(.70, .60, .47), R.PLACE.snow ? vec3(.80, .77, .72) : vec3(.84, .76, .64), pic(T.noise, p.mul(1.9), 1.9).g), stone = c.mul(tone).mul(mix(.62, 1.05, m.r)), fines = vec3(.285, .225, .155).mul(mix(.75, 1.1, m.r)).mul(c.g.mul(.35).add(.86))
      C.assign(mix(fines, stone, up)); D.assign(vec3(n.mul(mix(.58, .92, up)), h))
    })
    return mat3(C, D, vec3(0))
  })().toVar()
  return { col: all.element(0), n: all.element(1).xy, h: all.element(1).z }
}

const CITY = R.CITY, WINTER = R.WINTER, WET = R.WET
/** what is left of the last snow, 0 to 1 */
const snowAt = (T, p) => { const a = texture(T.noise, p.mul(1 / 23)), b = texture(T.noise, p.mul(1 / 3.1)); return smoothstep(.50, .60, a.r.mul(.6).add(a.b.mul(.15)).add(b.g.mul(.25))) }
/** a laid city pavement. at: metres along the street and across it, dir: the way of the street. Square concrete slabs with bevelled edges, none quite level; bands of small dark setts divide them; bricks: the strip of narrow pavers along the kerb */
const slabs = (T, p, at0, dir0, bricks = false) => {
  /* the way of the street is as long as the place is far from a mitre, 1 = ten metres: there the slabs of two streets meet on a strip of small setts, and the dark bands end before it */ const far9 = length(dir0).max(.01), dir = dir0.div(far9), infill = bricks ? float(0) : step(far9, .13), at = bricks ? at0 : mix(at0, p, infill), bands = float(0) /* no dark bands: in every bend and at every door their ends lay about as stumps */
  const px = length(vec2(dFdx(p.x), dFdy(p.x))).max(length(vec2(dFdx(p.y), dFdy(p.y)))), rnd = (v, k) => fract(sin(dot(v, vec2(12.9898, 78.233)).add(k)).mul(43758.5453))
  const v = abs(at.y), sett = bricks ? float(0) : max(step(4.5, v).mul(step(v, 5)), step(fract(at.x.div(6)), .5 / 6)).mul(bands).max(infill), size = bricks ? vec2(.20, .10) : mix(vec2(.5), mix(vec2(.1), vec2(.2), infill), sett), g0 = at.div(size), row = floor(g0.y), g = bricks ? vec2(g0.x.add(row.mod(2).mul(.5)), g0.y) : g0, id = floor(g), f = fract(g).mul(size), b = size.sub(f), e = min(min(f.x, b.x), min(f.y, b.y))
  const seen = smoothstep(.35, .06, px.div(size.y)), wide = px.max(.0035), joint = smoothstep(wide.mul(1.5).add(.002), wide.mul(.4), e).mul(seen).mul(float(.0055).div(wide).min(1)), own = rnd(id, 0), rim = x => smoothstep(.016, .003, x), near = smoothstep(.02, .004, px)
  const tilt = vec2(own, rnd(id, 7)).sub(.5).mul(mix(.045, .12, sett)).mul(seen), n = vec2(rim(b.x).sub(rim(f.x)), rim(b.y).sub(rim(f.y))).mul(.55).mul(near).add(tilt)
  const a = texture(T.noise, p.mul(1 / 7)), fine = texture(T.noise, p.mul(2.1)), damp = smoothstep(.22, .82, a.g.mul(.7).add(fine.r.mul(.3))), tone = bricks ? mix(vec3(.20, .165, .15), vec3(.235, .215, .20), rnd(id, 3)) : mix(vec3(.225, .222, .213), mix(vec3(.105, .106, .112), mix(vec3(.185, .182, .174), vec3(.235, .230, .220), a.g), infill) /* as light as the slabs beside it: a dark wedge lay in every bend */, sett)
  return { n: vec2(dir.x.mul(n.x).sub(dir.y.mul(n.y)), dir.y.mul(n.x).add(dir.x.mul(n.y))), col: tone.mul(mix(float(1), own.mul(.34).add(.82), seen)).mul(fine.g.mul(.30).add(.85)).mul(damp.mul(-.28).add(1)).mul(joint.mul(-.72).add(1)), damp } }

/** the middles of the bends. Slabs are laid street by street: they run straight on into the corner and meet the other street's on a mitre */
const MITRE = CITY ? BENDS.map(b => { const m = R.frame((b.a + b.e) / 2, {}); return { s: (b.a + b.e) / 2, m, a: R.frame(b.a - 3, {}), e: R.frame(b.e + 3, {}) } }) : []
const laid = (st, x, z, late) => { let b = null, best = 45; for (const q of MITRE) { const d = Math.abs(st - q.s); if (d < best) { best = d; b = q } } const h = b ? (x - b.m.x) * b.m.tx + (z - b.m.z) * b.m.tz : 0, f = !b ? R.frame(st, {}) : (Math.abs(h) < .01 ? late : h > 0) ? b.e : b.a, dx = x - f.x, dz = z - f.z; const g = b ? Math.min(1, Math.max(.05, Math.abs(h) / 10)) : 1; return [f.s + dx * f.tx + dz * f.tz, dz * f.tx - dx * f.tz - Math.sign(dz * f.tx - dx * f.tz) * R.HALF, f.tx * g, f.tz * g] }

/** colour + world normal of the open ground; w = (road distance, forest) */
export const groundLook = (T, w, N) => {
  const p = positionWorld.xz, big = texture(T.noise, p.mul(1 / 90)), mid = texture(T.noise, p.mul(1 / 17))
  const slope = float(1).sub(N.y), ragged = texture(T.noise, p.mul(1 / 2.3)).b.sub(.5).mul(R.DESERT ? .05 : .15).add(texture(T.noise, p.mul(1 / .7)).g.sub(.5).mul(R.DESERT ? .025 : .07)), steep9 = slope.add(mid.r.sub(.5).mul(.20).add(ragged).add(R.DESERT ? texture(T.noise, p.mul(1 / 6.3)).g.sub(.5).mul(.26) /* the land is made of big triangles: without this their edges were the edges of the rock, in zigzag */ : 0).mul(smoothstep(.06, .20, slope))), rockW = (R.DESERT ? smoothstep(.185, .325, steep9) /* dry grass thins out over bare earth before the rock begins: a sharp border through noise looked like camouflage paint */ : smoothstep(.215, .285, steep9)).mul(R.PLACE.wide ? smoothstep(.35, .8, w.y.add(mid.b.sub(.5).mul(.5))).mul(-.92).add(1) : 1).mul(R.PLACE.green && !CITY && !R.PLACE.snow ? smoothstep(.26, .40, mid.g.mul(.5).add(texture(T.noise, p.mul(1 / 9)).r.mul(.5)).add(ragged)).mul(smoothstep(.44, .34, slope)).mul(-.98).add(1) : 1)      /* in green country most of a low bank has grown over: a band of bare rock at the same height along the whole road looked painted */      // in the woods needles and moss lie on the banks too
  const woods = saturate(w.y.add(mid.g.sub(.5).mul(.7))), near = CITY ? smoothstep(7.5, 7.3, w.x) : smoothstep(2.7, .6, w.x.add(mid.b.sub(.5).mul(2.2)).add(ragged.mul(4))).mul(float(1).sub(smoothstep(.035, .10, slope.add(mid.r.sub(.5).mul(.05)).add(ragged.mul(.3)))))      /* gravel was tipped beside the road and stays where it is flat; it does not climb a bank */
  const straw0 = mix(texture(T.strawD, p.mul(1 / 2.6)).rgb, texture(T.strawD, p.yx.mul(1 / 9.7)).rgb, .4), straw = T.fine && !CITY && !R.PLACE.snow ? straw0.mul(mix(float(1), texture(T.strawD, p.yx.mul(vec2(1 / .83, -1 / .83)).add(.4)).g.mul(3.4).pow(1.5).clamp(.45, 1.7), smoothstep(19, 5, length(positionWorld.sub(cameraPosition))))) /* single stalks and crumbs close by, where the wide picture is a blur */ : straw0
  // dry gold on top, greener in the dips
  const away = smoothstep(6, 45, length(positionWorld.sub(cameraPosition))).mul(.65).add(.35), grass = straw.mul(mix(mix(vec3(1.02, .80, .47), vec3(.96, .86, .58), away), mix(vec3(.62, .66, .36), vec3(.55, .65, .36), away), smoothstep(.45, .75, big.g))).mul(mix(.72, 1.12, big.r)).mul(mix(vec3(1), vec3(.34, .62, .26), R.PLACE.green)).mul(WINTER ? vec3(.50, .52, .50) : vec3(1)).mul(R.PLACE.green && !CITY && !R.PLACE.snow ? (() => { const a = texture(T.noise, p.mul(1 / 7.3).add(.19)), b = texture(T.noise, p.yx.mul(1 / 2.9)); return mix(vec3(.62, .70, .58), vec3(1.20, 1.14, 1.04), smoothstep(.30, .68, a.r.mul(.40).add(b.g.mul(.34)).add(a.b.mul(.26)))) })() /* tussocks and hollows: beyond the last standing blades the meadow was as smooth as clay */ : vec3(1))
  const floor = texture(T.floorD, p.mul(1 / 3.1)).rgb.mul(vec3(.62, .55, .42))
  const laying = CITY && varying(attribute('lay', 'vec4')), gl = CITY ? slabs(T, p, laying.xy, laying.zw) : gravelLook(T, p, near), gravel = R.PLACE.paint === 'us' ? gl.col.mul(vec3(1.12, .95, .78)) /* the stone of the red hills: grey gravel turned blue in the shade */ : gl.col
  const spot = texture(T.noise, p.mul(1 / 31)), scrub = smoothstep(.58, .72, spot.b.mul(.6).add(mid.a.mul(.4))).mul(float(1).sub(near)), far = smoothstep(14, 60, length(positionWorld.sub(cameraPosition)))
  const SNOWY = !!R.PLACE.snow, bare = mix(mix(grass, floor, R.PLACE.wide ? woods.mul(mix(float(.85), float(1), smoothstep(10, 6.4, w.x))) : woods.mul(.85)), vec3(.17, .155, .075).mul(mix(.7, 1.3, mid.r)), scrub.mul(far.mul(.42).add(.12))), soil = SNOWY ? (() => { const thin = smoothstep(.70, .80, mid.r.mul(.55).add(texture(T.noise, p.mul(1 / 3.1)).g.mul(.45))), fine = texture(T.noise, p.mul(1 / 1.1)).r, slush = smoothstep(4.6, .4, w.x.add(mid.b.sub(.5).mul(3))); return mix(mix(mix(vec3(.58, .635, .715), vec3(.68, .72, .77), big.r), bare, thin.mul(.7)).mul(fine.mul(.14).add(.92)), mix(vec3(.13, .12, .11), vec3(.42, .43, .45), fine.mul(.5).add(mid.g.mul(.5))), slush.mul(.9)) })() : mix(WINTER ? mix(bare, vec3(.60, .64, .69), snowAt(T, p).mul(.85)) : bare, gravel, near)
  // rock from eight sides, always the two nearest ones (from only two sides it was pulled askew on every slope between them), each in two sizes so the picture never lines up with itself; layers of older and younger stone run through it at a slant
  const q = positionWorld, turn8 = atan(N.x, N.z.add(1e-5)).div(Math.PI / 4), k8 = turn8.floor(), wx = smoothstep(.44, .56, turn8.sub(k8)), along8 = k => { const a = k.mul(Math.PI / 4); return vec3(cos(a), 0, sin(a).negate()) }, on8 = (v, t) => vec2(dot(v, t), v.y.mul(.90).sub(v.x.mul(t.z.negate()).add(v.z.mul(t.x)).mul(.75))) /* up the slope, not only up: on a wall that leans back the height alone pulled the stone into streaks */, swap = smoothstep(.40, .60, mid.a.mul(.6).add(big.r.mul(.4)))
  const lay = q.y.add(p.x.mul(.11)).add(p.y.mul(.06)).add(mid.r.sub(.5).mul(1.1)), gx = dFdx(q).toVar(), gy = dFdy(q).toVar(), lx = dFdx(lay).toVar(), ly = dFdy(lay).toVar(), sw = swap.mul(.75).add(.12).mul(smoothstep(9, 46, length(positionWorld.sub(cameraPosition))).mul(.86).add(.14))      /* close by the fine picture, the wide one is a blur there */
  const cliff = Fn(() => {
    const C = vec3(.3, .25, .2).toVar(), D = vec3(0).toVar()
    If(rockW.greaterThan(.002), () => {
      const A = vec3(0).toVar(), a2 = vec2(0).toVar(), B = vec3(0).toVar(), b2 = vec2(0).toVar(), k = vec2(1 / 23.7, -1 / 23.7)
      const bend9 = R.DESERT ? (b => vec2(b.r.sub(.5), b.b.sub(.5)).mul(6))(texture(T.noise, p.mul(1 / 90)).level(5)) : null /* the picture is bent a little, differently everywhere: the same long cracks came back every few metres */, face = (P, Q, u0, x, y) => { const u = bend9 ? u0.add(bend9) : u0, at = inside(T, x, y), big2 = t => at(t, u.yx.mul(k).add(.37), 1 / 23.7, -1 / 23.7, true), small = t => at(t, u.mul(1 / 6.5), 1 / 6.5), other = t => at(t, u.yx.mul(vec2(1 / 8.9, -1 / 8.9)).add(.61), 1 / 8.9, -1 / 8.9, true), two = bend9 && T.fine ? smoothstep(.45, .55, texture(T.noise, u0.mul(1 / 23)).level(1).g.mul(.7).add(texture(T.noise, u0.mul(1 / 7)).level(2).r.mul(.3))).toVar() : null /* and in patches it lies there on its side: one long crack stood in the wall every six metres */, near8 = t => { if (!two) return small(t); const a = vec4(0).toVar(); If(two.lessThan(.995), () => { a.addAssign(small(t).mul(two.oneMinus())) }); If(two.greaterThan(.005), () => { a.addAssign(other(t).mul(two)) }); return a } /* only one of the two is read in most places */; P.assign(mix(near8(T.rockD), big2(T.rockD), sw).rgb); Q.assign((T.fine ? mix(near8(T.rockN), big2(T.rockN), sw) : small(T.rockN)).xy.mul(2).sub(1).mul(1.6)) }
      const tA = along8(k8.add(1)).toVar(), tB = along8(k8).toVar(); If(wx.greaterThan(.01), () => face(A, a2, on8(q, tA), on8(gx, tA), on8(gy, tA))); If(wx.lessThan(.99), () => face(B, b2, on8(q, tB), on8(gx, tB), on8(gy, tB)))
      const band = (f, y, o = 0) => { const c = texture(T.noise, vec2(lay.add(o).mul(f), y)); return T.fine ? c.grad(vec2(lx.mul(f), 0), vec2(ly.mul(f), 0)) : c.level(log2(max(abs(lx), abs(ly)).mul(f * 256).max(1))) }, layer = band(1 / 21, .31), thin = band(1 / 6.3, .77), ledge = thin.r.sub(band(1 / 6.3, .77, .22).r)
      const strata = mix(vec3(.80, .66, .56), vec3(1.26, 1.14, 1.02), smoothstep(.36, .64, layer.r.mul(.62).add(thin.g.mul(.38)))).mul(mix(vec3(1.10, .92, .80), vec3(.94, 1.0, 1.04), smoothstep(.4, .6, layer.b)))
      C.assign(mix(B, A, wx).mul(mix(.75, 1.25, big.b)).mul(vec3(1.05, .95, .84)).mul(strata)); if (R.PLACE.green) { const grey = dot(C, vec3(.35, .45, .2)); C.assign(mix(C, grey.mul(vec3(.86, .77, .62)), Math.min(1, R.PLACE.green * .95))) }      /* brown earth and grey stone in green country, red rock in the desert */
      D.assign(mix(tB.mul(b2.x).add(vec3(0, b2.y, 0)), tA.mul(a2.x).add(vec3(0, a2.y, 0)), wx).add(vec3(0, ledge.mul(3.2).clamp(-.8, .8), 0)))
    })
    return mat3(C, D, vec3(0))
  })().toVar(), rock = cliff.element(0), rockB = R.PLACE.green && !CITY && !SNOWY ? smoothstep(.42, .58, rockW.mul(.7).add(dot(rock, vec3(.35, .45, .2)).mul(.9))) : R.DESERT ? smoothstep(.31, .70, rockW.mul(.80).add(dot(rock, vec3(.35, .45, .2)).mul(.80)).add(big.g.sub(.5).mul(.12))) /* sand fills the cracks of the stone first: an even fade lay on the foot of every wall like smoke */ : rockW      /* turf ends at a stone, it does not fade into it: it fills the dark cracks first */
  const graze = smoothstep(.46, .16, abs(dot(N, sunDir))).mul(.90).oneMinus() /* where the sun only just passes along a wall, single bumps caught it and lay there like splinters of white paint */, eye9 = normalize(cameraPosition.sub(positionWorld)), glance = smoothstep(.12, .55, dot(eye9, normalize(eye9.add(sunDir)))).mul(.85).add(.15) /* and looking towards the sun over a wall the same bumps lit up as white sparks */, nr = cliff.element(1).mul(graze).mul(glance), ng = nrm(T.strawN, p.mul(1 / 2.6), 1.1).add(vec2(mid.g.sub(texture(T.noise, p.add(vec2(.35, 0)).mul(1 / 17)).g), mid.g.sub(texture(T.noise, p.add(vec2(0, .35)).mul(1 / 17)).g)).mul(far.mul(1.5 - 1.2 * R.PLACE.green).add(.5)))
  // what crumbles off a cut lies at its foot as loose earth, in tongues over grass and gravel: without it the grass ran along the wall like a painted band
  const talus = CITY || SNOWY ? float(0) : smoothstep(.40, .62, mid.b.mul(.55).add(texture(T.noise, p.mul(1 / 4.7)).r.mul(.45)).add(ragged)).mul(smoothstep(.012, .07, slope)).mul(smoothstep(8, 4.5, w.x)).mul(smoothstep(1, 2.2, w.x)).mul(R.PLACE.wide ? float(1).sub(woods.mul(.9)) : 1).mul(.85 - .42 * R.PLACE.green /* in green country grass holds the earth: brown clouds lay on every bank */).max(R.DESERT ? smoothstep(.10, .24, steep9.add(mid.g.sub(.5).mul(.10))).mul(.72) : 0), foot9 = mix(vec3(.33, .185, .105), vec3(.23, .185, .125), R.PLACE.green).mul(texture(T.noise, p.mul(1 / .9)).g.mul(.55).add(.68)).mul(mid.r.mul(.4).add(.8))
  const nf = mix(ng, gl.n, near); return { rough: CITY ? mix(float(.95), mix(float(.64), float(.50), gl.damp), near) /* low sun between leaves burnt white holes into anything smoother */ : null, col: (c => R.LAKE && !CITY && !SNOWY && !WINTER ? (() => { const t9 = positionWorld.y.sub(R.WATER).add(mid.g.sub(.5).mul(.9)).add(ragged.mul(3)); return mix(mix(c, mix(c, foot9.mul(mix(.72, 1.1, R.PLACE.green)), .8), smoothstep(1.5, .55, t9)), mix(vec3(.060, .046, .030), vec3(.040, .038, .026), R.PLACE.green), smoothstep(.62, .12, t9).mul(.85)) })() /* mud by the water, wet at the very edge: dry grass met the lake along a cut line */ : c)(mix(CITY || SNOWY ? soil : mix(soil, foot9, talus), rock, rockB)), n: normalize(N.add(mix(vec3(nf.x, 0, nf.y).mul(smoothstep(.50, .10, abs(dot(N, sunDir))).mul(.58).oneMinus()) /* the same on the ground with the sun low: needles and grit stood up like the grain of a rubber mat */, nr, rockB))), rockW: rockB, near, sward: float(1).sub(rockW).mul(float(1).sub(near)).mul(float(1).sub(woods.mul(.7))).mul(away).mul(.38).mul(CITY ? 1 : smoothstep(.15, 3.4, w.x)) /* none at the edge of the shoulder, which has none: with the sun low it drew a ruled line along every road */ }
}

/** the shape of the land in tiles, finer near the road. It needs nothing that is loaded, so it can be worked out while the pictures come down */
let made = null
/** how far a coarser triangle may lie off the fine ones, at four distances: metres up or down, lean of the ground, metres of shoulder distance, forest */
const EVEN = [[.06, .05, .5, .08], [.22, .11, 1.2, .15], [.60, .20, 2.5, .25], [1.6, .35, 5, .4]]
/** Triangles for a square of n x n cells: large ones where the ground is even, small ones where it is not, none under the road and its verge. No cracks inside: a big one takes up every corner of its smaller neighbours.
 *  Four versions one behind the other, for near and far: from[k] is where version k begins. */
function weave(n, H, N, D, W, hid, ring) {
  const M = n + 1, TOP = 16, at = (i, j) => j * M + i, sizes = [2, 4, 8, 16], E = {}
  for (const s of sizes) { const q = n / s, h = s / 2, e = E[s] = new Float32Array(q * q * 4), low = E[h]
    for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) { const o = (b * q + a) * 4, A = b * s * M + a * s, B = A + s, C = A + s * M, F = C + s, m = A + h * M + h; let y = 0, l = 0, d = 0, w = 0
      for (let k = 0; k < 5; k++) { const v = k === 0 ? m : k === 1 ? A + h : k === 2 ? C + h : k === 3 ? A + h * M : B + h * M, p = k === 2 ? C : k === 4 ? B : A, r = k === 1 ? B : k === 3 ? C : F      /* the middle of a side or of the square, and the two corners it lies between */
        y = Math.max(y, Math.abs(H[v] - (H[p] + H[r]) / 2)); l = Math.max(l, Math.abs(N[v * 3] - (N[p * 3] + N[r * 3]) / 2), Math.abs(N[v * 3 + 2] - (N[p * 3 + 2] + N[r * 3 + 2]) / 2)); d = Math.max(d, Math.abs(D[v] - (D[p] + D[r]) / 2)); w = Math.max(w, Math.abs(W[v] - (W[p] + W[r]) / 2)) }
      let y1 = 0, l1 = 0, d1 = 0, w1 = 0; if (low) for (let k = 0; k < 4; k++) { const u = ((b * 2 + (k >> 1)) * q * 2 + a * 2 + (k & 1)) * 4; y1 = Math.max(y1, low[u]); l1 = Math.max(l1, low[u + 1]); d1 = Math.max(d1, low[u + 2]); w1 = Math.max(w1, low[u + 3]) }
      e[o] = Math.max(y, y1) + .4 * Math.min(y, y1); e[o + 1] = Math.max(l, l1) + .3 * Math.min(l, l1); e[o + 2] = Math.max(d, d1); e[o + 3] = Math.max(w, w1) } }
  const gone = {}; for (const s of [1, ...sizes]) { const q = n / s, g = gone[s] = new Uint8Array(q * q), l = gone[s / 2]; for (let b = 0; b < q; b++) for (let a = 0; a < q; a++) g[b * q + a] = s === 1 ? hid[at(a, b)] & hid[at(a + 1, b)] & hid[at(a, b + 1)] & hid[at(a + 1, b + 1)] : l[b * 2 * q * 2 + a * 2] & l[b * 2 * q * 2 + a * 2 + 1] & l[(b * 2 + 1) * q * 2 + a * 2] & l[(b * 2 + 1) * q * 2 + a * 2 + 1] }
  const V = M * M, skirt = new Map(ring.map((v, k) => [v, V + k])), idx = [], from = []
  for (const tol of EVEN) { from.push(idx.length); const leaves = [], used = new Uint8Array(V)
    const go = (i, j, s) => { const o = j / s * (n / s) + i / s; if (gone[s][o]) return; if (s === 1 || tol.every((t, k) => E[s][o * 4 + k] <= t)) { leaves.push([i, j, s]); used[at(i, j)] = used[at(i + s, j)] = used[at(i, j + s)] = used[at(i + s, j + s)] = 1; return } const h = s / 2; go(i, j, h); go(i + h, j, h); go(i, j + h, h); go(i + h, j + h, h) }
    for (let j = 0; j < n; j += TOP) for (let i = 0; i < n; i += TOP) go(i, j, TOP)
    for (const [i, j, s] of leaves) { if (s === 1 && i && j && i + 1 < n && j + 1 < n) { const a = at(i, j), b = a + 1, c = a + M, d = c + 1; (i + j) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); continue } const p = []; for (let k = 0; k < s; k++) p.push(at(i, j + k)); for (let k = 0; k < s; k++) p.push(at(i + k, j + s)); for (let k = 0; k < s; k++) p.push(at(i + s, j + s - k)); for (let k = 0; k < s; k++) p.push(at(i + s - k, j))
      const r = p.filter(v => used[v]), a = at(i, j), b = a + s, c = a + s * M, d = c + s
      if (r.length === 4) s === 1 && (i + j) & 1 ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); else { const m = at(i + s / 2, j + s / 2); r.forEach((v, k) => idx.push(m, v, r[(k + 1) % r.length])) }
      if (!i || !j || i + s === n || j + s === n) r.forEach((v, k) => { const w = r[(k + 1) % r.length], vi = v % M, wi = w % M, vj = (v - vi) / M, wj = (w - wi) / M; if (vi === wi && (vi === 0 || vi === n) || vj === wj && (vj === 0 || vj === n)) { const x = skirt.get(v), y = skirt.get(w); idx.push(w, v, y, v, x, y) } }) } }
  from.push(idx.length); return { idx: V + ring.length > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), from }
}
export function landShape() {
  if (made) return made
  const rings = {}, ringOf = n => rings[n] ||= (() => { const ring = []; for (let i = 0; i <= n; i++) ring.push(i); for (let j = 1; j <= n; j++) ring.push(j * (n + 1) + n); for (let i = n - 1; i >= 0; i--) ring.push(n * (n + 1) + i); for (let j = n - 1; j > 0; j--) ring.push(j * (n + 1)); return ring })()

  const tiles = [], tile = (x0, z0, size, SEG) => {
    const st = size / SEG, ring = ringOf(SEG), V = (SEG + 1) ** 2, hid = new Uint8Array(V), dd = new Float32Array(V), ww = new Float32Array(V), hh = new Float32Array(V), M = SEG + 3, H = new Float32Array(M * M), H0 = new Float32Array(M * M), D = new Float32Array(M * M)
    const mid = R.project(x0 + size / 2, z0 + size / 2), close = Math.abs(mid.lat) < size * .71 + 130
    for (let j = 0; j < M; j++) { let hint; for (let i = 0; i < M; i++) {
      const x = x0 + (i - 1) * st, z = z0 + (j - 1) * st, k = j * M + i
      if (close) {
        const p = R.project(x, z, hint !== undefined && st < 5 ? hint : undefined); hint = Math.abs(p.lat) < 12 ? p.s : undefined      /* further out the next leg of a hairpin may be the nearer one */
        const e = Math.abs(p.lat) - p.f.half - R.SHOULDER; D[k] = e + Math.min(16 * p.f.path, 2.5 + 6 * p.f.path); if (e < 11 && i > 0 && j > 0 && i < M - 1 && j < M - 1) hid[(j - 1) * (SEG + 1) + i - 1] = 1
        H0[k] = R.height(x, z, p); H[k] = H0[k] - (e < -.2 ? .35 : CITY && onSquare(x, z, 1.5) ? .6 : .02); if (e < 8.4 && st < 5) { for (const [u, w] of [[st, 0], [-st, 0], [0, st], [0, -st], [st, st], [-st, st], [st, -st], [-st, -st]]) H[k] = Math.min(H[k], R.height(x + u, z + w)); H[k] -= .35 } else if (e < 13.6 && st < 5) H[k] -= .3 * Math.min(1, (13.6 - e) / 3)      // the verge below lies on top of it here: no corner of a triangle may look out of a foot of a slope
      } else { D[k] = 999; H[k] = H0[k] = R.land(x, z) }
    } }
    if (close && !CITY) for (const F of [H, H0]) { const a = F.slice(); for (let j = 1; j < M - 1; j++) for (let i = 1; i < M - 1; i++) { const k = j * M + i; if (D[k] < (R.DESERT ? 8.4 : 13.6)) continue; const m = (a[k - 1] + a[k + 1] + a[k - M] + a[k + M] + (a[k - M - 1] + a[k - M + 1] + a[k + M - 1] + a[k + M + 1]) * .5) / 6, d = a[k] - m; F[k] = D[k] < 13.6 ? F === H ? Math.min(a[k], m - .25) : a[k] : m + clamp(d, -.16, .16) /* under the verge it stays below the rounded rows: one looked through under its edge at the sky */ } }      // the upper edge of a cutting runs aslant over the squares: it was a row of folded paper points
    const P = new Float32Array((V + ring.length) * 3), N = new Float32Array(P.length), Wt = new Float32Array((V + ring.length) * 2)
    for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) {
      const v = j * (SEG + 1) + i, k = (j + 1) * M + i + 1, x = x0 + i * st, z = z0 + j * st
      P[v * 3] = x; P[v * 3 + 1] = H[k]; P[v * 3 + 2] = z
      const nx = H0[k - 1] - H0[k + 1], nz = H0[k - M] - H0[k + M], l = Math.hypot(nx, 2 * st, nz); N[v * 3] = nx / l; N[v * 3 + 1] = 2 * st / l; N[v * 3 + 2] = nz / l
      Wt[v * 2] = D[k]; Wt[v * 2 + 1] = R.forest(x, z); hh[v] = H[k]; dd[v] = Math.min(D[k], 14); ww[v] = Wt[v * 2 + 1]
    }
    ring.forEach((a, k) => { const v = V + k; for (let c = 0; c < 3; c++) { P[v * 3 + c] = P[a * 3 + c]; N[v * 3 + c] = N[a * 3 + c] } P[v * 3 + 1] -= 1 + st * 1.2; Wt[v * 2] = Wt[a * 2]; Wt[v * 2 + 1] = Wt[a * 2 + 1] })
    tiles.push({ x0, z0, size, n: SEG, P, N, Wt, ...weave(SEG, hh, N, dd, ww, hid, ring) })
  }
  const split = (x, z, size) => {
    const d = Math.abs(R.project(x + size / 2, z + size / 2).lat)
    if (size > 200 && d < size * .71 + 60) { const h = size / 2; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) split(x + i * h, z + j * h, h) } else tile(x, z, size, size === 200 && d < 167 ? 96 : 48)
  }
  for (let i = -3; i < 3; i++) for (let j = -3; j < 3; j++) split(i * 400, j * 400, 400)
  return made = { tiles }
}

/** metres beside the road at which the verge has a row of corners */
export const VERGE = [1.5, 1.9, 2.25, 2.6, 3.1, 3.8, 4.8, 6.2, 8, 10, 12.4, 15, 16.4]
export function makeLand(scene, T) {
  const m = new LandMaterial({ roughness: 1, metalness: 0 })
  const w = varying(attribute('w', 'vec2')), g = groundLook(T, w, normalize(varying(normalLocal)))
  m.colorNode = g.col; m.normalNode = toView(g.n); m.roughnessNode = g.rough || float(.96); m.sward = WINTER ? g.sward.mul(.3) : g.sward; m.aoNode = under(false).x
  m.envMapIntensity = 1; if (R.PLACE.snow) m.outputNode = vec4(output.rgb.mul(lampLight()), output.a)
  if (!R.PLACE.snow) { const Nw = normalize(varying(normalLocal)); m.receivedShadowPositionNode = positionWorld.add(Nw.mul(smoothstep(.24, .05, dot(Nw, sunDir)).mul(.5))) } /* where the sun only grazes a hill, the steps of the shadow picture lay on it as fine stripes */

  const group = new THREE.Group(); group.name = 'land'; const { tiles } = landShape(), parts = []
  for (const { P, N, Wt, idx, from, x0, z0, size } of tiles) {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('w', new THREE.BufferAttribute(Wt, 2)); if (CITY) geo.setAttribute('lay', new THREE.BufferAttribute(new Float32Array(P.length / 3 * 4), 4)); if (R.PLACE.snow) geo.setAttribute('lamp', new THREE.BufferAttribute(nearest(P), 3)); parts.push({ geo, idx, from, box: [x0, z0, size] }) }

  // the verge: the first metres beside the shoulder, cut exactly along the road. The big tiles are too coarse for the foot of a cut, they stood up to 70 cm out of the ground
  const E = VERGE, CW = E.length, LEN = 188, fr = {}
  for (const side of [1, -1]) for (let s0 = 0; s0 < R.N; s0 += LEN) {
    const rows = [], end = Math.min(s0 + LEN, R.N), S = []; for (let s = s0; s < end; s += 1.45) S.push([s, 1]); S.push([end, 0]); for (const b of MITRE) if (b.s >= s0 && b.s < end) S.push([b.s, 0], [b.s, 1]); S.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const Ly = []; for (const [st, late] of S) { R.frame(st, fr); if (CITY) for (const e of E) { const l = side * (fr.half + e); Ly.push(...laid(st, fr.x - fr.tz * l, fr.z + fr.tx * l, late)) } rows.push(E.map((e, k) => { const l = side * (fr.half + e), x = fr.x - fr.tz * l, z = fr.z + fr.tx * l, p = R.project(x, z, e > 7 ? undefined : st), y0 = R.height(x, z, p), y = !R.DESERT || e < 7 || Math.abs(y0 - fr.y) < 2 ? y0 : (m => m + clamp(y0 - m, -.10, .10))([-2.9, -1.45, 1.45, 2.9].reduce((n, t) => { const u = x + fr.tx * t, v = z + fr.tz * t; return n + R.height(u, v, R.project(u, v)) }, 0) / 4) /* the top of a cutting crosses these rows aslant: it stood there in folded points */; return [x, y - (k === CW - 1 ? 3 : k === 0 ? .12 : 0), z, Math.abs(p.lat) - p.f.half - R.SHOULDER + Math.min(16 * p.f.path, 2.5 + 6 * p.f.path) /* where the path begins the gravel ends here as soon as on the shoulder: it went on behind a ruled line */, y] })) }
    const P = [], N = [], W2 = [], I = []
    rows.forEach((row, j) => row.forEach((v, k) => { const a = row[Math.max(0, Math.min(CW - 3, k - 1))], b = row[Math.min(CW - 2, k + 1)], c = rows[Math.max(0, j - 1)][k], d = rows[Math.min(rows.length - 1, j + 1)][k], ax = b[0] - a[0], ay = b[4] - a[4] /* as it lies, not as it is drawn: the first row is sunk under the shoulder, and with that the strip beside every road leaned ten degrees too much and ended in a ruled line */, az = b[2] - a[2], bx = d[0] - c[0], by = d[4] - c[4], bz = d[2] - c[2]
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; let l = Math.hypot(nx, ny, nz) * Math.sign(ny || 1); nx /= l; ny /= l; nz /= l; P.push(v[0], v[1], v[2])
      if (E[k] > 9) { const t = 100 / 48, h = (u, w) => R.height(v[0] + u, v[2] + w, R.project(v[0] + u, v[2] + w)), gx = h(-t, 0) - h(t, 0), gz = h(0, -t) - h(0, t), g = Math.hypot(gx, 2 * t, gz), f = smooth(9, 14, E[k]); nx += (gx / g - nx) * f; ny += (2 * t / g - ny) * f; nz += (gz / g - nz) * f; l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l }      /* where the verge ends it leans like the tiles below it, so no edge shows */
      N.push(nx, ny, nz); W2.push(v[3], R.forest(v[0], v[2]))
      if (j < rows.length - 1 && k < CW - 1) { const q = j * CW + k; side > 0 ? I.push(q, q + 1, q + CW, q + 1, q + CW + 1, q + CW) : I.push(q, q + CW, q + 1, q + 1, q + CW, q + CW + 1) } }))
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); geo.setAttribute('w', new THREE.Float32BufferAttribute(W2, 2)); if (CITY) geo.setAttribute('lay', new THREE.Float32BufferAttribute(Ly, 4)); if (R.PLACE.snow) geo.setAttribute('lamp', new THREE.BufferAttribute(nearest(P), 3)); parts.push({ geo, idx: new Uint16Array(I) })
  }
  pack(group, m, parts, o => { o.castShadow = o.receiveShadow = true; o.layers.enable(STATIC); o.renderOrder = .5 /* after all that stands on it */ })

  // mountains around: polar grid, each row one step further in and out than drawn, so slopes and hollows come from the neighbours
  const [A, B] = T.fine ? [600, 72] : [400, 56], K = A + 1, rr = j => 1150 * Math.pow(6200 / 1150, j / (B - 1)), Y = new Float32Array(A * (B + 2)), P = new Float32Array(K * B * 3), N = new Float32Array(K * B * 3), C = new Float32Array(K * B)
  for (let j = -1; j <= B; j++) for (let i = 0, r = rr(j); i < A; i++) { const a = i / A * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; Y[(j + 1) * A + i] = R.land(x, z, r > 1300) - (Math.max(Math.abs(x), Math.abs(z)) < 1210 ? 14 : 0) }
  for (let j = 0, v = 0; j < B; j++) for (let i = 0, r = rr(j); i <= A; i++, v++) {
    const a = i / A * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a), k = (j + 1) * A + i % A, l = (j + 1) * A + (i + A - 1) % A, q = (j + 1) * A + (i + 1) % A, y = Y[k]
    const across = (Y[q] - Y[l]) / (r * 4 * Math.PI / A), out = (Y[k + A] - Y[k - A]) / (rr(j + 1) - rr(j - 1)), nx = -(across * ca + out * sa), nz = -(out * ca - across * sa), len = Math.hypot(nx, 1, nz)
    P[v * 3] = sa * r; P[v * 3 + 1] = y; P[v * 3 + 2] = ca * r; N[v * 3] = nx / len; N[v * 3 + 1] = 1 / len; N[v * 3 + 2] = nz / len; C[v] = clamp(.5 + (y - (Y[l] + Y[q] + Y[k - A] + Y[k + A]) / 4) / (r * .012))
  }
  const far = new THREE.BufferGeometry(); far.setAttribute('position', new THREE.BufferAttribute(P, 3)); far.setAttribute('normal', new THREE.BufferAttribute(N, 3)); far.setAttribute('c', new THREE.BufferAttribute(C, 1)); 
  const nn = normalize(varying(normalLocal)), hollow = varying(attribute('c', 'float')), crag = smoothstep(.25, .45, float(1).sub(nn.y)), bn = texture(T.noise, positionWorld.xz.mul(1 / 900)), n2 = texture(T.noise, positionWorld.xz.mul(1 / 160))
  const mf = new THREE.MeshLambertNodeMaterial()
  mf.colorNode = mix(mix(mix(vec3(.30, .23, .12), vec3(.12, .17, .06), R.PLACE.green), vec3(.10, .13, .06), smoothstep(.42, .6, bn.r.add(n2.g.sub(.5).mul(.5)).add(hollow.sub(.5).mul(-.35)))), vec3(.27, .23, .19), crag).mul(hollow.mul(.7).add(.6))
  if (R.PLACE.alps) { const y = positionWorld.y.add(n2.g.sub(.5).mul(190)).add(bn.r.sub(.5).mul(260)), n3 = texture(T.noise, positionWorld.xz.mul(1 / 61).add(positionWorld.y.mul(1 / 140))), rib = nn.y.add(hollow.sub(.5).mul(-.9)).add(n2.b.sub(.5).mul(.75)).add(n3.r.sub(.5).mul(.55)) /* bare rock where it is steep or stands out, snow in the hollows */, snow = smoothstep(560, 760, y).mul(smoothstep(.50, .66, rib)), rock = smoothstep(380, 560, y); mf.colorNode = mix(mix(mf.colorNode, vec3(.25, .245, .25).mul(hollow.mul(.7).add(.6)).mul(n2.r.mul(.5).add(.75)), rock), vec3(.86, .89, .95).mul(hollow.mul(.35).add(.75)), snow) }
  mf.emissiveNode = mf.colorNode.mul(vec3(.34, .42, .55)).mul(nn.y.mul(.5).add(.5))
  /* in eight pieces, so that what lies behind you costs nothing */ const SLICE = 8, w8 = A / SLICE, ring8 = []; for (let k = 0; k < SLICE; k++) { const I8 = []; for (let j = 0; j < B - 1; j++) for (let i = k * w8; i < (k + 1) * w8; i++) { const v = j * K + i; I8.push(v, v + K, v + 1, v + 1, v + K, v + K + 1) }
    const g = new THREE.BufferGeometry(); /* only its own corners */ const mine = [...new Set(I8)], to = new Map(mine.map((v, i) => [v, i])); for (const n of ['position', 'normal', 'c']) { const a = far.attributes[n], s = a.itemSize, b = new Float32Array(mine.length * s); mine.forEach((v, i) => { for (let c = 0; c < s; c++) b[i * s + c] = a.array[v * s + c] }); g.setAttribute(n, new THREE.BufferAttribute(b, s)) } ring8.push({ geo: g, idx: Uint16Array.from(I8, v => to.get(v)) }) }
  pack(group, mf, ring8, o => { o.receiveShadow = false; o.renderOrder = .6 })
  scene.add(group)
  const at = new Map(), q = { y: 0, e: 0, f: 0, g: 0 }; for (const t of tiles) for (let x = t.x0; x < t.x0 + t.size; x += 100) for (let z = t.z0; z < t.z0 + t.size; z += 100) at.set(Math.floor(x / 100) * 1000 + Math.floor(z / 100), t)
  /** the land's tiles as drawn at x, z (the verge, up to 15 m beside the road, lies on top of them and has the exact height): height y, metres from the shoulder's edge e, forest f, steepness g. The object is used again by the next call */
  const ground = (x, z) => { const t = at.get(Math.floor(x / 100) * 1000 + Math.floor(z / 100)); if (!t) return null
    const SEG = t.n, st = t.size / SEG, W = SEG + 1, u = (x - t.x0) / st, v = (z - t.z0) / st, i = Math.min(SEG - 1, u | 0), j = Math.min(SEG - 1, v | 0), f = u - i, g = v - j, a = j * W + i, b = a + 1, c = a + W, d = c + 1, h = n => t.P[n * 3 + 1]
    let A, B, C, k, l; if ((i + j) & 1) { if (f + g <= 1) { A = a; B = b; C = c; k = f; l = g } else { A = d; B = c; C = b; k = 1 - f; l = 1 - g } } else if (g >= f) { A = a; B = d; C = c; k = f; l = g - f } else { A = a; B = d; C = b; k = g; l = f - g }
    const o = 1 - k - l; q.y = h(A) * o + h(B) * k + h(C) * l; q.e = t.Wt[A * 2] * o + t.Wt[B * 2] * k + t.Wt[C * 2] * l; q.f = t.Wt[A * 2 + 1] * o + t.Wt[B * 2 + 1] * k + t.Wt[C * 2 + 1] * l; q.g = Math.hypot(h(b) + h(d) - h(a) - h(c), h(c) + h(d) - h(a) - h(b)) / (2 * st); return q }
  return { group, material: m, ground }
}

/** how hard cars brake here, [on the way out, on the way back]: the last 40 m before a sharp bend */
const brakes = s => { let a = 0, b = 0; for (const q of BENDS) { const d = q.a + 6 - s, e = s - q.e + 6; if (d > 0 && d < 42) a = Math.max(a, Math.min(1, d / 6, (42 - d) / 16)); if (e > 0 && e < 42) b = Math.max(b, Math.min(1, e / 6, (42 - e) / 16)) } return [a, b] }

export function makeRoad(scene, T) {
  // strips of 60 m; across: gravel edge, tarmac, gravel edge
  const cover0 = (d, h, w) => min(d.add(w.mul(.5)), h).sub(max(d.sub(w.mul(.5)), float(h).negate())).div(w).clamp(0, 1), RACE = R.PLACE.paint === 'race', ART = RACE || CITY, US = R.PLACE.paint === 'us'
  const across = [-R.HALF - R.SHOULDER - .7, -R.HALF - R.SHOULDER, -R.HALF - (CITY ? .22 : 1.2), ...(CITY ? [-R.HALF - .07] : []), -R.HALF, -2.7, -1.3, 0, 1.3, 2.7, R.HALF, ...(CITY ? [R.HALF + .07] : []), R.HALF + (CITY ? .22 : 1.2), R.HALF + R.SHOULDER, R.HALF + R.SHOULDER + .7]
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 })
  const q = varying(attribute('q', 'vec3')), lat = q.x, s = q.y, N = normalize(varying(normalLocal)), tan = normalize(varying(attribute('t', 'vec3')))
  const q0 = attribute('q', 'vec3').y, at0 = (x, y) => texture(T.noise, vec2(x, y)).level(0), on = at0(q0.mul(.006), .13)
  const wv = varying(vec4(at0(.5, q0.mul(.0021)).r, at0(.2, q0.mul(.0026)).r, at0(.2, q0.mul(.017)).g, at0(.6, q0.mul(.017)).g)), rv = varying(vec4(at0(q0.mul(.006), .61).r, at0(q0.mul(.006), .83).r, on.g, on.b))
  const n1 = texture(T.noise, vec2(lat.mul(.11), s.mul(.035))), n2 = texture(T.noise, vec2(lat.mul(.45), s.mul(.4))), n3 = texture(T.noise, vec2(lat.mul(.02).add(.3), s.mul(.011))), n4 = texture(T.noise, vec2(lat.mul(.9), s.mul(.55)))
  // the tarmac ends in a broken lip a few centimetres high: rag is its outline, its slope gives the lip a lit and a dark side
  const TRAIL = !!R.PLACE.wide, hw = TRAIL ? varying(attribute('way', 'vec2')) : null, half = TRAIL ? hw.x : float(R.HALF), p = positionWorld.xz, near = T.fine ? smoothstep(12, 2.5, length(positionWorld.sub(cameraPosition))) : float(0)
    const al = abs(lat), r0 = n2.g.sub(.5).mul(.34).add(smoothstep(.56, .66, n4.r).mul(smoothstep(.45, .6, n1.g)).mul(.20)).add(texture(T.noise, vec2(lat.mul(3.1), s.mul(2.3))).r.sub(.5).mul(.10)), firm = RACE ? smoothstep(.001, .004, varying(attribute('b', 'float'))).mul(.94).oneMinus().mul(.12) : float(1), edge = al.sub(half).add(CITY ? 0 : n1.b.sub(.5).mul(.3).add(r0).mul(firm)), lip = smoothstep(-.07, -.015, edge).mul(smoothstep(.02, -.004, edge))
  const flat = (a, b) => texture(T.noise, vec2(a.mul(.45), b.mul(.4))).level(0).g.sub(.5).mul(.34).add(smoothstep(.56, .66, texture(T.noise, vec2(a.mul(.9), b.mul(.55))).level(0).r).mul(smoothstep(.45, .6, n1.g)).mul(.20)).add(texture(T.noise, vec2(a.mul(3.1), b.mul(2.3))).level(0).r.sub(.5).mul(.10))
  const fall = CITY ? vec2(0) : T.fine ? Fn(() => { const o = vec2(sign(lat).mul(lip).mul(.7), 0).toVar(); If(lip.mul(near).greaterThan(.01), () => { const f0 = flat(lat, s); o.assign(vec2(flat(lat.add(.025), s).sub(f0).div(.025).add(sign(lat)), flat(lat, s.add(.025)).sub(f0).div(.025)).clamp(-2, 2).mul(lip).mul(.9)) }); return o })() : vec2(sign(lat).mul(lip).mul(.7), 0)
  // a path through the woods: rolled gravel, paler where everyone rides, needles and leaves over the edges
  const woody = TRAIL ? smoothstep(.46, .54, hw.y.add(n2.r.sub(.5).mul(.20)).add(n1.b.sub(.5).mul(.14)).add(n4.g.sub(.5).mul(.16))).toVar() /* the tar ends in one ragged line across the road: islands of gravel in it looked like camouflage */ : float(0), path = g => { if (!TRAIL) return US ? { ...g, col: g.col.mul(vec3(1.12, .95, .78)) /* the same red stone as on the land beside it, or the shoulder ended in a ruled line */ } : g; const rim = smoothstep(-.55, .25, edge.add(n2.g.sub(.5).mul(.9))), leaf = texture(T.floorD, p.mul(1 / 3.1)).rgb.mul(vec3(.66, .55, .40)), used = smoothstep(.75, .1, abs(al.sub(half.mul(.38))))
    return { ...g, col: mix(g.col, mix(g.col.mul(vec3(1.02, .90, .74)).mul(used.mul(.34).add(.80)), leaf, rim), woody.max(smoothstep(.02, .22, hw.y).mul(rim)) /* before the tar ends the woods already lie over the outer shoulder: it met the forest floor in a ruled line */), n: g.n.mul(woody.mul(used).mul(-.35).add(1)) } }
  const gr = CITY ? (() => { const way = normalize(tan.xz), g = slabs(T, p, vec2(s, lat.sub(sign(lat).mul(R.HALF + .2))), way, true), stone = smoothstep(.205, .195, edge), k = fract(s), gap = smoothstep(.012, .004, min(k, k.oneMinus())).mul(smoothstep(.03, .008, length(vec2(dFdx(s), dFdy(s)))))
    return { ...g, n: g.n.mul(stone.oneMinus()), h: float(0), col: mix(g.col, vec3(.30, .30, .295).mul(fract(sin(floor(s).mul(91.7)).mul(4375.5)).mul(.16).add(.86)).mul(n2.g.mul(.25).add(.86)).mul(gap.mul(-.6).add(1)).mul(smoothstep(.22, .195, edge).mul(.3).add(.7)).mul(mix(float(.62), float(1), smoothstep(.02, .07, edge))), stone) } })() : path(gravelLook(T, p, TRAIL ? smoothstep(-1.05, -.95, edge).max(step(.02, hw.y)) : smoothstep(-1.05, -.95, edge)))      // the kerb stone, then slabs
  const loose = smoothstep(-1, 0, edge).mul(smoothstep(.44, .70, n4.g.mul(.6).add(n2.r.mul(.4)))), spill = smoothstep(0, .12, gr.h.add(loose.mul(.95)).sub(1)), gw = CITY ? smoothstep(-.006, .010, edge) : max(max(smoothstep(-.006, .010, edge), spill), woody)   // single stones lie on the tarmac
  const pr = vec2(lat, s).mul(1 / 3.2), pc = vec2(lat.mul(1 / 4.1).add(.37), s.mul(1 / 4.1)), crackW = smoothstep(.5, .62, n3.r).mul(RACE ? .15 : 1)
  const cg = [dFdx(pc).toVar(), dFdy(pc).toVar()], crk = Fn(() => { const C = vec3(.095).toVar(), D = vec3(0).toVar(); If(crackW.greaterThan(.002), () => { const at = inside(T, ...cg); C.assign(at(T.crackD, pc, 1).rgb); D.assign(vec3(at(T.crackN, pc, 1).xy.mul(2).sub(1), 0)) }); return mat3(C, D, vec3(0)) })().toVar()
  const rd0 = texture(T.roadD, pr).rgb, rd = RACE ? mix(rd0, vec3(.238, .221, .208), smoothstep(6, 26, length(positionWorld.sub(cameraPosition))).mul(.65)) : rd0 /* new tarmac: from further off the repeat of the picture would show as squares */, ck = crk.element(0), z = mix(rd.g.sub(.216).mul(14), ck.g.sub(.095).mul(16), crackW).clamp(-1.6, 1.6)   // z: how far a stone in the tarmac stands out
  const grit = T.fine ? mix(float(1), texture(T.roadD, pr.yx.mul(3.7).add(.21)).g.div(.216), near.mul(.6)) : float(1), tar = mix(rd.mul(vec3(.40, .385, .37)), ck.mul(vec3(.92, .88, .84)), crackW.mul(.85)).mul(grit)
  const u = abs(al.sub(R.LANE)).sub(.78), rut = u.mul(exp(u.mul(u).div(-.09))).mul(-.10).mul(sign(al.sub(R.LANE))).mul(sign(lat)), wave = vec2(n3.a.sub(.49).mul(.024).add(rut), n1.r.sub(.51).mul(.017))   // ruts a few millimetres deep where tyres run, so the low sun does not lie on it as on a table
  const polish = smoothstep(.42, .12, abs(abs(al.sub(R.LANE)).sub(.78)))                             // where car tyres run
  // newer, darker repairs: cut out with a saw, so straight, one lane or half of one, with tar along the cut
  const fix = RACE || TRAIL ? null : (() => { const c = s.div(27).floor(), t = texture(T.noise, vec2(c.mul(.377).add(.11), c.mul(.219).add(.63))).level(0), long = t.g.mul(5).add(1.2), sideL = t.b.sub(.5).sign(), w2 = mix(float(.62), float(1.28), step(.5, t.a)), mid2 = sideL.mul(mix(R.HALF - 1.15, 1.62, step(.5, t.a))), d = min(long.sub(abs(s.sub(c.add(.5).mul(27)).add(t.r.sub(.5).mul(14)))), w2.sub(abs(lat.sub(mid2)))).add(n4.g.sub(.5).mul(.05)); return { in: smoothstep(-.012, .012, d).mul(step(.5, t.r)), cut: cover0(abs(d), .022, max(length(vec2(dFdx(lat), dFdy(lat))), length(vec2(dFdx(s), dFdy(s)))).max(.014)).mul(step(.5, t.r)) } })(), patch = fix ? fix.in : float(0)
  const wear = smoothstep(.25, .62, n2.b.mul(.6).add(n2.r.mul(.4)).add(polish.mul(-.05)))
  const foot = v => length(vec2(dFdx(v), dFdy(v))).max(.014).toVar(), wide = foot(lat), tall = foot(s), cover = (d, h, w) => min(d.add(w.mul(.5)), h).sub(max(d.sub(w.mul(.5)), float(h).negate())).div(w).clamp(0, 1), line = (c, h) => cover(abs(al.sub(c)), h, wide)
  // paint wears off the stones that stand out first, and breaks where the tarmac is cracked
  const keep = smoothstep(-.4, .4, wear.mul(1.7).sub(.38).sub(z.mul(.30))).mul(.80).add(.16).mul(mix(1, smoothstep(.02, .055, ck.g), crackW)), grain = z.mul(.10).add(1)
  const dash = cover(fract(s.div(6)).sub(.5).mul(6), 1, tall), yellow = US ? line(float(.115), float(.056)).mul(keep) : float(0), rim = line(float(US ? 3.62 : R.HALF - (RACE ? .82 : .30)), float(.059)).mul(keep).mul(TRAIL ? smoothstep(.22, .02, hw.y.add(n2.g.sub(.5).mul(.12))) : 1) /* the paint ends some way before the road does */.mul(CITY ? 0 : 1), white = US || RACE ? rim : max(rim, line(float(0), float(.06)).mul(dash).mul(keep).mul(TRAIL ? smoothstep(.22, .02, hw.y.add(n2.g.sub(.5).mul(.12))) : 1).mul(CITY ? (d => step(.999, d.z).mul(step(d.y, .5)).oneMinus())(varying(attribute('d', 'vec3'))) : 1) /* no dash through a zebra crossing */)
  // a race track: red and white kerbs inside and outside the bends
  const kerb = RACE ? cover(al.sub(R.HALF - .40), .33, wide).mul((b9 => b9.sub(.006).div(fwidth(b9).max(1e-7)).add(.5).clamp(0, 1))(varying(attribute('b', 'float'))) /* it ends with a cut, it does not fade away */) : float(0), pair = mix(smoothstep(tall.mul(-.7), tall.mul(.7), abs(fract(s.div(2).add(.25)).sub(.5)).sub(.25).mul(2)), float(.5), smoothstep(.4, 1.6, tall)), kerbs = mix(vec3(.50, .022, .018), vec3(.70, .69, .66), pair).mul(wear.mul(.22).add(.80))
  // black tyre marks where cars brake for the bends: attribute k holds how much, per lane
  const k = varying(attribute('k', 'vec2')), kk = mix(k.y, k.x, step(0, lat)), wob = wv.x.sub(.5).mul(1.5), skid = smoothstep(.115, .05, abs(abs(al.sub(R.LANE).add(wob)).sub(.74)))
    .add(smoothstep(.10, .05, abs(abs(al.sub(R.LANE).add(wv.y.sub(.5).mul(1.8)).add(.22)).sub(.70))).mul(RACE ? 0 : .6)).mul(smoothstep(.34, .52, mix(wv.z, wv.w, step(0, lat)))).mul(mix(.6, 1, n2.r)).mul(RACE ? smoothstep(.36, .60, mix(wv.w, wv.y, step(0, lat.mul(al.sub(R.LANE))))) /* every mark begins and ends where it likes: eight side by side were a painted pattern */ : 1).mul(kk).clamp(0, 1)
  const base0 = tar.mul(mix(.86, 1.16, n1.r)).mul(polish.mul(-.13).add(1)).mul(patch.mul(-.28).add(1)).mul(skid.mul(-.74).add(1)).mul(smoothstep(-.10, -.01, edge).mul(-.12).add(1))
  // a road nobody has mended for years: holes with a broken edge, full of black water, and packed snow between the ruts and along the sides
  const RU = !!R.PLACE.snow, pit = RU ? (() => { const c = s.div(5).floor(), t = texture(T.noise, vec2(c.mul(.317).add(.21), c.mul(.143).add(.47))).level(0), x = lat.sub(t.g.sub(.5).mul(13).clamp(-(R.HALF - 1.15), R.HALF - 1.15) /* never over the edge: it bit round pieces out of the snow */), y = s.sub(c.add(.5).mul(5)).sub(t.b.sub(.5).mul(4)), size = t.r.sub(.34).mul(2.6).clamp(0, .66), d = length(vec2(x, y.mul(.72))).add(n4.g.sub(.5).mul(.15)).add(n2.r.sub(.5).mul(.34)), is = step(.06, size); return vec3(smoothstep(size.add(.045), size.sub(.055), d), smoothstep(size.add(.26), size.add(.05), d.add(n4.b.sub(.5).mul(.16))), smoothstep(size.sub(.42), size.add(.10), d)).mul(is) })().toVar() : vec3(0), holes = pit.x, rim9 = RU ? holes.mul(holes.oneMinus()).mul(4) : float(0), broken = RU ? pit.y.mul(holes.oneMinus()) : float(0) /* round every hole the tarmac has crumbled down to its stones */, slush = RU ? smoothstep(.53, .68, n3.g.mul(.5).add(n4.r.mul(.30)).add(pit.z.mul(.05)).add(n2.b.mul(.18))).mul(holes) : float(0) /* half melted snow swims in the water, most of it at the edge */
  const packed = RU ? smoothstep(.50, .66, smoothstep(R.HALF - 1.5, R.HALF - .1, al).mul(.42).add(smoothstep(.55, .1, al).mul(.20)).add(n1.g.mul(.35)).add(n2.g.mul(.32)).sub(polish.mul(.34))).mul(pit.x.max(pit.y.mul(.8)).oneMinus()).max(slush.mul(.26)).toVar() : float(0)
  const base = RU ? mix(mix(mix(base0.mul(1.12).mul(smoothstep(.62, .40, n1.b.mul(.6).add(n2.g.mul(.4))).mul(.35).add(.75)), mix(vec3(.030, .027, .024), vec3(.17, .155, .135), n4.b.mul(n4.r).mul(1.9)), broken.mul(.85)), mix(vec3(.026, .025, .025), vec3(.062, .056, .050), pit.z), holes), vec3(.42, .45, .49).mul(n4.g.mul(.5).add(.68)), packed.mul(.94)).mul(rim9.mul(-.35).add(1)) : base0
  const finish = step(abs(s.sub(60)), .5).mul(step(al, R.HALF - .22)).mul(mix(lat.mul(2).floor().add(s.sub(59.5).mul(2).floor()).mod(2), float(.5), smoothstep(.16, .5, tall))) /* from further off the checks are one grey band: they were a jagged thread */.mul(wear.mul(.45).add(.5))   // start and finish: two rows of checks
  // words and pictures on a race track (racepaint.js): attribute d holds how far past the middle of one we are, and which
  const art = ART ? Fn(() => { const d = varying(attribute('d', 'vec3')), u = vec2(lat.div(WIDE).add(.5), d.x.div(LONG).add(.5)).toVar(), k = d.y.add(.5).floor().toVar(), gx = dFdx(u).toVar(), gy = dFdy(u).toVar(), c = vec4(0).toVar(), cell = vec2(1 / COLS, 1 / ROWS)
    If(d.z.greaterThan(.999).and(u.x.greaterThan(.01)).and(u.x.lessThan(.99)).and(u.y.greaterThan(.01)).and(u.y.lessThan(.99)), () => { const at = vec2(k.mod(COLS), float(ROWS - 1).sub(k.div(COLS).floor())).add(u).mul(cell); const sheet = paintSheet(), one = (x, y) => texture(sheet, at.add(vec2(x, y).mul(cell).div(512))).grad(gx.mul(cell), gy.mul(cell)); c.assign(one(.85, .3).add(one(-.3, .85)).add(one(-.85, -.3)).add(one(.3, -.85)).mul(.25)); c.mulAssign(smoothstep(.10, .52, c.a).toVar()) /* four looks a texel apart: from one the edge of a letter came out as steps */ }); return c })().toVar() : null
  const painted0 = mix(mix(mix(base, vec3(.70, .42, .06).mul(grain), yellow), vec3(.72, .70, .66).mul(grain), RU ? white.mul(smoothstep(.30, .02, packed.max(holes))).mul(.7) /* under the snow, never on it */ : white), vec3(.74, .72, .68), finish), painted = RACE ? mix(mix(painted0, kerbs, kerb), art.rgb.div(art.a.max(.02)).mul(.80).mul(grain), art.a.mul(keep.mul(.55).add(.42))) : CITY ? mix(painted0.mul(texture(T.noise, p.mul(3.7)).g.mul(.7).add(.65)), art.rgb.div(art.a.max(.02)).mul(.80).mul(grain), art.a.mul(keep.mul(.55).add(.42))) : painted0
  // cracks sealed with black tar, as road crews do it: some run along the road, others straight across a lane, over the paint too
  const wig = (x, k) => texture(T.noise, vec2(x, k)), l2 = wig(s.mul(.055), .37), run = (c, k, o) => cover(abs(lat.sub(c).add(k.sub(.5).mul(1.5)).add(l2.g.sub(.5).mul(.24))), .023, wide).mul(smoothstep(.50, .53, o))
  const cell = s.div(9).floor(), pick = wig(cell.mul(.317), cell.mul(.173).add(.05)), at = s.sub(cell.add(.5).mul(9)).add(pick.r.sub(.5).mul(5)).add(wig(lat.mul(.16), cell.mul(.391)).g.sub(.5).mul(.9))
  const seal = max(max(run(float(.55), rv.x, rv.z), run(float(-2.75), rv.y, rv.w)), cover(abs(at), .021, tall).mul(step(.52, pick.b)).mul(step(lat.mul(pick.a.sub(.5).sign()), .35))).mul(smoothstep(-.02, -.12, edge)).mul(patch.oneMinus()).max(fix ? fix.cut.mul(.8).mul(smoothstep(-.02, -.12, edge)) : 0).mul(l2.b.mul(.5).add(.6)).clamp(0, 1).mul(RACE ? .12 : RU ? packed.oneMinus().mul(pit.y.oneMinus()) : 1)
  // sand: q.z is how deep it lies. It fills the gaps between the stones first; the wind draws it out across the road and lays it in small waves
  const sp = vec2(lat.mul(.17).add(s.mul(.045)), s.mul(.15).sub(lat.mul(.05))) /* tongues that run askew with the wind, not a comb across the road */, sx = dFdx(sp).toVar(), sy = dFdy(sp).toVar(), pgx = dFdx(p).toVar(), pgy = dFdy(p).toVar(), sandy = Fn(() => {
    const C = vec3(0).toVar(), D = vec3(0).toVar(), tilt = float(0).toVar(); If(q.z.greaterThan(.004), () => {
      const at = inside(T, pgx, pgy), w = texture(T.noise, sp).grad(sx, sy), drive = exp(abs(abs(abs(lat.add(w.b.sub(.5).mul(.5))).sub(R.LANE)).sub(.78)).div(.24).pow(2).negate()).mul(w.g.mul(.5).add(.62)).toVar() /* the ruts of the cars */, g = at(T.noise, p.mul(1 / 1.3), 1 / 1.3), u = q.z.add(w.r.sub(.5).mul(.62).add(w.g.sub(.5).mul(.30)).add(g.r.sub(.5).mul(.16)).mul(smoothstep(0, .30, q.z))).sub(drive.mul(.17))
      const film = smoothstep(.02, .20, u.sub(z.mul(.045))), deep = smoothstep(.20, .36, u), c = at(T.sandD, p.mul(1 / 1.5), 1 / 1.5).rgb, c2 = at(T.sandD, p.mul(1 / 5.3), 1 / 5.3).rgb, n = at(T.sandN, p.mul(1 / 1.5), 1 / 1.5).xy.mul(2).sub(1)
      const calm = smoothstep(.060, .018, wide.max(tall.mul(.5))).mul(smoothstep(.34, .7, u)).mul(drive.oneMinus().max(0)), f = lat.mul(54).add(g.g.mul(5)).add(w.b.mul(9)).add(sin(s.mul(2.3).add(w.a.mul(9))).mul(1.1)), wave = cos(f).add(cos(f.mul(2).add(.8)).mul(.35))
      C.assign(c.mul(c2.g.div(.159).mul(.35).add(.65)).mul(vec3(1.8, 2.04, 2.32)).mul(mix(.80, 1.06, deep)).mul(sin(f).mul(calm).mul(.10).add(1))); D.assign(vec3(n.mul(.9), max(film.mul(.80), deep))); tilt.assign(wave.mul(calm).mul(w.a.mul(.12).add(.06)).add(sin(s.mul(42)).mul(drive).mul(smoothstep(.030, .012, wide)).mul(.10)))
    }); return mat3(C, D, vec3(tilt, 0, 0)) })().toVar(), sand = sandy.element(1).z
  const dusty = CITY || RU ? painted : mix(painted, gr.col.mul(.86), smoothstep(-.42, .0, edge).mul(smoothstep(.30, .62, n2.r.mul(.55).add(n4.b.mul(.45)))).mul(.72)) /* dust and grit wash over the broken edge: bare tarmac lay on the gravel like black flakes */
  m.colorNode = mix(mix(mix(dusty, vec3(.024, .023, .022), seal.mul(.85)), (RU ? mix(gr.col.mul(.45), mix(vec3(.36, .37, .39), mix(vec3(.62, .67, .74), mix(vec3(.13, .12, .11), vec3(.42, .43, .45), texture(T.noise, p.mul(1 / 1.1)).r.mul(.5).add(texture(T.noise, p.mul(1 / 17)).g.mul(.5))), .9), smoothstep(.45, 1.25, edge.add(n2.b.sub(.5).mul(.7)))) /* it goes over into the very snow of the land beyond, or a straight line stays between them */, smoothstep(.36, .62, n2.g.mul(.5).add(n4.r.mul(.3)).add(edge.mul(.22)).add(texture(T.noise, vec2(lat.mul(.09), s.mul(.021))).r.sub(.5).mul(1.1))).max(smoothstep(1.1, 1.7, edge))) : gr.col).mul(mix(.40, 1, smoothstep(-.004, .085, edge).max(spill.mul(.8)).max(woody).max(RU ? 1 : 0))), gw), sandy.element(0), sand)
  if (RU) { /* the trodden snow lies over the broken edge of the tarmac too and thins out on the stones: a black, torn outline ran along the whole road */ const over9 = packed.mul(smoothstep(.95, .05, edge.add(n4.r.sub(.5).mul(.7)).add(n2.g.sub(.5).mul(.9)))).mul(gw); m.colorNode = mix(m.colorNode, vec3(.40, .43, .47).mul(n4.g.mul(.5).add(.66)), over9.mul(.92)) }
  // winter: the whole road is damp, and water stands in the ruts, along the kerb and in every hollow, a millimetre or two deep
  const low = texture(T.noise, vec2(lat.mul(.085).add(.4), s.mul(.028))), pool = WET ? smoothstep(.535, .635, low.r.mul(.55).add(low.g.mul(.25)).add(n2.r.mul(.12)).add(polish.mul(.055)).add(smoothstep(R.HALF - 1.1, R.HALF, al).mul(.10))).mul(smoothstep(.02, -.02, edge)).mul(mix(float(1), float(.02), smoothstep(6, 21, length(positionWorld.sub(cameraPosition))))).mul(packed.oneMinus()).mul(RU ? smoothstep(.50, .62, n3.b.mul(.5).add(n1.b.mul(.5))).mul(.8) : 1).max(holes.mul(smoothstep(.84, .40, pit.z.add(n4.g.sub(.5).mul(.55)).add(n2.g.sub(.5).mul(.35)))) /* the water fills the deep part, round it lies wet mud: a mirror up to the broken edge looked like a sticker */.mul(slush.mul(-.8).add(1)).mul(smoothstep(4, 15, length(positionWorld.sub(cameraPosition))).mul(-.52).add(.74))).toVar() : null, film = WET ? smoothstep(.02, -.02, edge).mul(n1.g.mul(.25).add(RU ? .16 : .36)).mul(packed.mul(-.85).add(1)).max(pool).toVar() : null
  let wet9 = null; const sky9 = (c, k) => { /* water shows the sky of that side, blue or red: the light it is lit with is the mean of all sides and lay in it like sand */ const d = positionWorld.sub(cameraPosition).normalize(), lum = q => q.dot(vec3(.2126, .7152, .0722)), h0 = hazeColor(vec3(d.x, d.y.abs(), d.z)), h = mix(h0, vec3(lum(h0)), .20) /* half grey it looked like cardboard beside blue tarmac */; const low9 = lum(c).min(lum(h).mul(.30)); return mix(mix(c, h.mul(low9.div(lum(h).max(1e-3))), k.clamp(0, 1)) /* the brown of the mud and the pink of the far side are kept out of it: holes looked like cardboard */, h.mul(low9.div(lum(h).max(1e-3))).mul(n3.b.mul(.5).add(.75) /* no water is one flat tone */).mul(vec3(.94, .97, 1.06)), k.mul(n4.r.mul(.5).add(.45)).clamp(0, .8)) /* and never brighter than a good part of it: pale discs looked like paper */ }
  if (WET) { m.colorNode = m.colorNode.mul(film.mul(-.36).add(1)); if (RU) wet9 = pool.div(mix(float(1), float(.02), smoothstep(6, 21, length(positionWorld.sub(cameraPosition)))).max(.05)).clamp(0, 1); m.outputNode = vec4(RU ? sky9(output.rgb, wet9).mul(lampLight()).mul(holes.mul(slush.oneMinus()).mul(T.fine ? .60 : .4).mul(smoothstep(42, 12, length(positionWorld.sub(cameraPosition)))) /* far off a hole is a damp patch, no black disc */.mul(smoothstep(2.5, 8, length(positionWorld.sub(cameraPosition)))).mul(smoothstep(.62, .22, cameraPosition.sub(positionWorld).normalize().y)) /* looking down into it one sees mud, no mirror */.oneMinus()) : output.rgb, film.add(1)) }      // a hole mirrors the houses and the blue sky of this picture (post.js), not the grey day of the light it is lit with
  const tn = mix(nrm(T.roadN, pr, CITY ? 1.25 : .75), crk.element(1).xy, crackW).mul(near.mul(.6).add(1)).mul(smoothstep(.55, .98, dot(normalize(positionWorld.sub(cameraPosition)), sunDir)).mul(CITY ? .62 : .5).oneMinus()) /* against the low sun every crack shone: the road was wrinkled leather */.mul(seal.mul(-.8).add(1)).mul(WET ? pool.mul(-.97).add(1) : 1).add(fall).add(WET ? wave.mul(pool.mul(-.97).add(1)) : wave), gn = gr.n.mul(smoothstep(.50, .10, abs(dot(N, sunDir))).mul(.45).oneMinus()), side = normalize(tan.cross(N))
  m.receivedShadowPositionNode = positionWorld.add(vec3(0, .05, 0)).sub(sunDir.mul(.065))       // a shadow only begins some centimetres behind what throws it, and the sun is low: the foot on the ground seemed to float. The road throws no shadow on itself, so it can be asked a little further back
  const sh = under(true); m.aoNode = sh.x; m.receivedShadowNode = Fn(([lit]) => lit.mul(sh.y))
  m.normalNode = toView(normalize(N.add(mix(mix(side.mul(tn.x).add(tan.mul(tn.y)), vec3(gn.x, 0, gn.y), gw), vec3(sandy.element(1).x, 0, sandy.element(1).y).add(side.mul(sandy.element(2).x)), sand))))
  m.roughnessNode = mix((WET ? float(.80).sub(polish.mul(smoothstep(.3, .7, n1.a).mul(.18).add(.04))).sub(n1.g.mul(.1)) : float(.90).sub(polish.mul(.035)).sub(n1.g.mul(.06))).add(n2.g.sub(.48).mul(.10)).add(n3.a.sub(.49).mul(.06)).sub(yellow.add(white).mul(.12)).add(seal.mul(.06)) /* tar smoother than the road shone like a thread of gold against the sun */.clamp(.55, .95), float(1), max(gw, sand))
  if (WET) m.roughnessNode = mix(mix(m.roughnessNode, float(.34), film.mul(.9)), float(.05), pool).mul(gw.oneMinus()).add(gw.mul(CITY ? mix(float(.62), float(.46), gr.damp) : 1))

  const L = 60, count = Math.ceil(R.N / L), parts = [], o = {}, group = new THREE.Group(); group.name = 'road'
  for (let c = 0; c < count; c++) {
    const P = [], N = [], Q = [], Tn = [], K = [], Bd = [], Pd = [], Wy = [], I = [], a = c * L, b = Math.min(R.N, a + L), heap = R.SAND.some(q => q.s + q.l * 1.6 > a && q.s - q.l * 1.6 < b), cols = heap ? [...across, ...Array.from({ length: 40 }, (_, i) => -5.5 + i * .282)].sort((x, y) => x - y) : across, W = cols.length
    for (let st = a; ; st = Math.min(b, st + (heap ? .4 : 1.5))) {
      R.frame(st, o); const rx = -o.tz, rz = o.tx
      const art = ART && paintAt(st), row = cols.map(l0 => { const l = TRAIL ? Math.abs(l0) >= R.HALF ? Math.sign(l0) * (Math.abs(l0) - R.HALF + o.half) : l0 * o.half / R.HALF : l0; const x = o.x + rx * l, z = o.z + rz * l; return [x, R.height(x, z, { s: o.s, lat: l, f: o }), z] })
      row.forEach((v, k) => {
        const u = row[Math.max(0, k - 1)], w = row[Math.min(W - 1, k + 1)], ax = [w[0] - u[0], w[1] - u[1], w[2] - u[2]], t = [o.tx, o.grade, o.tz], up = heap ? o.grade + (R.sand(st + .2, cols[k]) - R.sand(st - .2, cols[k])) * .15 : o.grade
        const n = [ax[1] * t[2] - ax[2] * up, ax[2] * t[0] - ax[0] * t[2], ax[0] * up - ax[1] * t[0]], l = Math.hypot(...n)
        P.push(v[0], v[1] - (k && k < W - 1 ? 0 : .28), v[2]); N.push(n[0] / l, n[1] / l, n[2] / l); if (TRAIL) Wy.push(o.half, o.path); Q.push(TRAIL ? Math.abs(cols[k]) >= R.HALF ? Math.sign(cols[k]) * (Math.abs(cols[k]) - R.HALF + o.half) : cols[k] * o.half / R.HALF : cols[k], st, heap ? R.sand(st, cols[k]) : 0); Tn.push(...t); K.push(...brakes(st)); if (ART) Pd.push(...art); Bd.push(Math.max(...[-14, -7, 0, 7, 14].map(d => Math.abs(R.CURV[Math.floor(st + d + R.N) % R.N]))))
      })
      if (st === b) break
    }
    const rows = P.length / 3 / W
    for (let j = 0; j < rows - 1; j++) for (let k = 0; k < W - 1; k++) { const v = j * W + k; I.push(v, v + 1, v + W, v + 1, v + W + 1, v + W) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(Tn, 3)); g.setAttribute('k', new THREE.Float32BufferAttribute(K, 2)); if (RACE) g.setAttribute('b', new THREE.Float32BufferAttribute(Bd, 1)); if (TRAIL) g.setAttribute('way', new THREE.Float32BufferAttribute(Wy, 2)); if (ART) g.setAttribute('d', new THREE.Float32BufferAttribute(Pd, 3)); if (RU) g.setAttribute('lamp', new THREE.BufferAttribute(nearest(P), 3)); parts.push({ geo: g, idx: new Uint16Array(I) })
  }
  pack(group, m, parts, o => { o.renderOrder = -1; o.receiveShadow = true })
  scene.add(group); return group
}

export function makeLake(scene, T, skyTex) {
  const m = new THREE.NodeMaterial(); m.fog = true
  m.colorNode = Fn(() => {
    const p = positionWorld.xz, v = normalize(positionWorld.sub(cameraPosition)), d = length(positionWorld.sub(cameraPosition))
    /* every layer lies at its own angle, or their squares add up to a grid seen from above */ const w = (f, a, b, c, s) => { const t = texture(T.noise, vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))).mul(f).add(vec2(time.mul(a), time.mul(b)))).rg.sub(.5); return vec2(t.x.mul(c).add(t.y.mul(s)), t.y.mul(c).sub(t.x.mul(s))) }, gust = texture(T.noise, vec2(p.x.mul(.91).sub(p.y.mul(.42)), p.x.mul(.42).add(p.y.mul(.91))).mul(.0043).add(time.mul(.0012))).r
    const k = float(1).div(d.mul(.013).add(1)), n = normalize(vec3(w(.087, .012, .02, .82, .57).add(w(.293, -.03, .017, .31, .95)).add(w(.0237, .004, -.005, .97, -.24)).mul(k.mul(.33).add(.028)).mul(smoothstep(.30, .66, gust).mul(.85).add(.35)), 1).xzy)
    const r = reflect(v, n), up = vec3(r.x, abs(r.y).add(.02), r.z).normalize(), calm9 = smoothstep(12, 200, d).mul(.15) /* far off many small waves share a pixel: a hard edge there looked like ice floes */, F = pow(float(1).sub(saturate(dot(v.negate(), n))), 5).mul(.96).add(.04)
    const sky = mix(R.DESERT ? vec3(.33, .415, .52) : vec3(.30, .45, .66), hazeColor(up), pow(saturate(float(1).sub(up.y)), 2.6)).toVar(); { /* how high over the far shore the mirrored look passes: below the tops it meets hills and trees, above them sky. Near that shore the water is dark, on this side it is bright */
      const P = p.sub(vec2(R.LAKE.x, R.LAKE.z)), flat9 = length(up.xz).max(.05), h = up.xz.div(flat9), b = dot(P, h), Rw = R.DESERT ? 256 : 342, t = b.mul(b).sub(dot(P, P)).add(Rw * Rw).max(0).sqrt().sub(b).max(5), hit = P.add(h.mul(t)).div(Rw), top = texture(T.noise, hit.mul(.9).add(.3)).level(0).r.mul(R.DESERT ? 46 : 24).add(texture(T.noise, hit.mul(5.3)).level(0).g.mul(R.DESERT ? 9 : 17)), over = up.y.div(flat9).mul(t)
      const e = smoothstep(top.mul(1.35).add(calm9.mul(30)), top.mul(.62), over); sky.assign(mix(sky, mix(R.DESERT ? vec3(.155, .108, .062) /* the dry hills */ : vec3(.030, .040, .022), sky, .20), e.mul(.86))) }      // the woods on the other shore stand on their heads in it
    const glint = pow(saturate(dot(up, sunDir)), 420).mul(38).add(pow(saturate(dot(up, sunDir)), 60).mul(1.6))
    return vec4(mix(R.DESERT ? vec3(.040, .050, .040) : vec3(.018, .045, .052), sky, F).add(vec3(1, .72, .42).mul(glint)), 1)
  })()
  const g = new THREE.CircleGeometry(700, 48).rotateX(-Math.PI / 2), mesh = new THREE.Mesh(g, m); mesh.position.set(R.LAKE.x, R.WATER, R.LAKE.z); mesh.matrixAutoUpdate = false; mesh.updateMatrix()
  scene.add(mesh); return mesh
}
