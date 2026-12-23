// The rider: one skeleton of 13 parts, clothes as smooth skinned shapes, and a pose solver for riding a wheel.
// Local axes: right +x, up +y, forward -z. Every part's rest rotation is identity.
import * as THREE from 'three/webgpu'
import { positionGeometry as pg, normalGeometry, vec2, vec3, vec4, float, mix, smoothstep, saturate, abs, texture, normalize, dot, step, length, max, min, normalView, cross, cameraViewMatrix, sin, varying, uniform } from 'three/tsl'
import { cone, ball, box, smin, smax, surfaceNets } from './sdf.js'
import { clamp, lerp, damp, smooth, noise } from './util.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z), A = 40 * Math.PI / 180, sa = Math.sin(A), ca = Math.cos(A), SH = .204, HU = .020 // shoulder half width, extra neck
export const LEN = { ua: .285, fa: .255, th: .43, sh: .42 }
const arm = s => { const a = [s * SH, 1.435, .012], b = [a[0] + s * sa * LEN.ua, a[1] - ca * LEN.ua, .012], c = [b[0] + s * sa * LEN.fa, b[1] - ca * LEN.fa, .012]; return { a, b, c, d: [c[0] + s * sa * .10, c[1] - ca * .10, .005] } }
const leg = s => ({ a: [s * .092, .935, 0], b: [s * .098, .505, -.004], c: [s * .100, .085, .02], d: [s * .106, .03, -.15] })
const aR = arm(1), aL = arm(-1), lR = leg(1), lL = leg(-1)
/** part: parent, joint, far end, radius, mass */
export const PARTS = [
  { n: 'pelvis', p: -1, a: [0, .96, 0], b: [0, 1.06, 0], r: .125, m: 13 },
  { n: 'chest', p: 0, a: [0, 1.09, .008], b: [0, 1.42, .008], r: .135, m: 26 },
  { n: 'head', p: 1, a: [0, 1.515, .008], b: [0, 1.665 + HU, -.005], r: .135, m: 6.5 },
  { n: 'uarmR', p: 1, a: aR.a, b: aR.b, r: .062, m: 2.4 }, { n: 'farmR', p: 3, a: aR.b, b: aR.d, r: .048, m: 2 },
  { n: 'uarmL', p: 1, a: aL.a, b: aL.b, r: .062, m: 2.4 }, { n: 'farmL', p: 5, a: aL.b, b: aL.d, r: .048, m: 2 },
  { n: 'thighR', p: 0, a: lR.a, b: lR.b, r: .083, m: 8.5 }, { n: 'shinR', p: 7, a: lR.b, b: lR.c, r: .058, m: 4 }, { n: 'footR', p: 8, a: lR.c, b: lR.d, r: .045, m: 1.6 },
  { n: 'thighL', p: 0, a: lL.a, b: lL.b, r: .083, m: 8.5 }, { n: 'shinL', p: 10, a: lL.b, b: lL.c, r: .058, m: 4 }, { n: 'footL', p: 11, a: lL.c, b: lL.d, r: .045, m: 1.6 }
]
const ID = Object.fromEntries(PARTS.map((p, i) => [p.n, i]))

// ---------------------------------------------------------------- clothes
const segD = (p, x, y, z) => { const [ax, ay, az] = p.a, dx = p.b[0] - ax, dy = p.b[1] - ay, dz = p.b[2] - az, l = dx * dx + dy * dy + dz * dz; let t = ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / l; t = clamp(t); return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t) - p.r }
function skin(geo, bones, power = 5) {
  const P = geo.attributes.position, n = P.count, I = new Uint16Array(n * 4), W = new Float32Array(n * 4)
  for (let i = 0; i < n; i++) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i)
    const w = bones.map(b => [b, 1 / Math.pow(Math.max(segD(PARTS[b], x, y, z) + .05, .012), power)]).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((q, e) => q + e[1], 0)
    w.forEach((e, k) => { I[i * 4 + k] = e[0]; W[i * 4 + k] = e[1] / s })
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); return geo
}
const bend = (f, k) => (x, y, z) => f(x, y, z) + k(x, y, z)
const folds = (x, y, z) => Math.sin(58 * y + 5 * Math.sin(11 * x + 6 * z) + 3 * Math.sin(17 * z + 4 * y)) * .5 + Math.sin(31 * x - 24 * y + 4 * Math.sin(13 * z)) * .3 + Math.sin(83 * y - 40 * x + 23 * z) * .2
const near = (c, r) => (x, y, z) => { const d = Math.hypot(x - c[0], y - c[1], z - c[2]) / r; return d < 1 ? (1 - d * d) ** 2 : 0 }

let GEO
function build() {
  if (GEO) return GEO
  const torso = [cone([-.128, 1.402, .012], [.128, 1.402, .012], .080, .080), cone([-.084, 1.30, .002], [.084, 1.30, .002], .126, .126), cone([-.055, 1.13, .002], [.055, 1.13, .002], .118, .118), cone([-.055, .985, .004], [.055, .985, .004], .124, .124)]
  const both = f => [1, -1].map(f), on = (l, t, z = 0) => [l.a[0] + (l.b[0] - l.a[0]) * t, l.a[1] + (l.b[1] - l.a[1]) * t, l.a[2] + z]
  const sl = [aR, aL].map(a => [cone(a.a, a.b, .066, .059), cone(a.b, a.c, .060, .042)]), el = [near(aR.b, .13), near(aL.b, .13)], wa = near([0, 1.03, 0], .20), hemCut = y => .905 - y
  // muscles, right then left
  const pec = both(q => ball([q * .072, 1.338, -.090], [.084, .062, .046])), lat = both(q => ball([q * .132, 1.265, .040], [.056, .130, .066])), trap = both(q => cone([q * .040, 1.530, .024], [q * .155, 1.458, .016], .038, .048)), delt = both(q => ball([q * (SH + .022), 1.425, .012], [.070, .078, .074])), blade = both(q => ball([q * .075, 1.345, .090], [.072, .085, .042]))
  const bi = [aR, aL].map(l => ball(on(l, .55, -.026), [.050, .072, .046])), tri = [aR, aL].map(l => ball(on(l, .45, .032), [.050, .080, .044])), brach = [aR, aL].map(l => ball([l.b[0] + (l.c[0] - l.b[0]) * .24, l.b[1] + (l.c[1] - l.b[1]) * .24, .008], [.054, .070, .052]))
  const belly = ball([0, 1.082, -.074], [.150, .138, .118])
  const body = (x, y, z) => {
    let d = 1e3; const zz = z * 1.08, i = x > 0 ? 0 : 1; for (const f of torso) d = smin(d, f(x, y, zz), .07)
    d = smin(d, belly(x, y, z), .05); d = smin(d, lat[i](x, y, z), .05); d = smin(d, blade[i](x, y, z), .04); d = smin(d, pec[i](x, y, z), .022); d = smin(d, trap[i](x, y, z), .04)
    let q = smin(sl[i][0](x, y, z), sl[i][1](x, y, z), .03); q = smin(q, bi[i](x, y, z), .02); q = smin(q, tri[i](x, y, z), .02); q = smin(q, brach[i](x, y, z), .025); q = smin(q, delt[i](x, y, z), .02)
    return smin(d, q, .035)
  }
  const jacket = (x, y, z) => {
    const s = x > 0 ? 0 : 1; let d = smin(body(x, y, z), cone([0, 1.44, .012], [0, 1.505, .010], .078, .070)(x, y, z), .03)   // short collar
    d += folds(x, y, z) * (.0010 + .0036 * el[s](x, y, z) + .0040 * wa(x, y, z))
    return smax(smax(d, hemCut(y), .015), y - 1.500 - z * .10, .008)
  }
  const neck = (x, y, z) => { let d = cone([0, 1.40, .020], [0, 1.64, .004], .074, .062)(x, y, z); const q = x > 0 ? 1 : -1; d = smin(d, cone([q * .022, 1.455, -.036], [q * .058, 1.61, .022], .018, .022)(x, y, z), .02); return d - .0 }
  // armour: thick plates that follow the body underneath
  const rb = (x, y, cx, cy, hx, hy, r) => { const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r }
  const plate = (x, y, z) => {
    const ax = Math.abs(x), d = body(x, y, z); if (d > .06) return d
    const front = Math.min(rb(ax, y, .081, 1.335 - ax * .10, .073, .074, .030), rb(ax, y, .050, 1.214, .043, .026, .012), rb(ax, y, .053, 1.148, .046, .027, .012), rb(ax, y, .050, 1.080, .043, .028, .014))
    const back = Math.min(rb(ax, y, .090, 1.352, .062, .078, .028), ...[1.430, 1.372, 1.314, 1.256, 1.198, 1.140].map((h, i) => rb(ax, y, 0, h, .025 + (i > 2 ? .030 : 0), .0255, .010)))
    return smax(d - .0155 - (z < .012 ? .013 * clamp((1.18 - y) / .10) : 0), z < .012 ? Math.max(front, z + .030) : Math.max(back, .030 - z), .010)
  }
  const cap = (x, y, z) => { const q = x > 0 ? 1 : -1, l = q > 0 ? aR : aL, u = (x - l.a[0]) * q * sa - (y - l.a[1]) * ca, o = (x - l.a[0]) * q * ca + (y - l.a[1]) * sa, r = Math.hypot(o, z - .012)   // along the arm, outward
    let d = 1e3; for (const [t, w, k] of [[-.018, .062, .000], [.052, .030, -.005], [.098, .026, -.010]]) d = Math.min(d, smax(Math.hypot(Math.max(Math.abs(u - t) - w * .5, 0) * 1.0, r) - (.094 + k - Math.max(0, -u) * .30), Math.max(Math.abs(u - t) - w * .5, -o + .012 + Math.abs(z - .012) * .10), .010)); return d }
  const bracer = (x, y, z) => { const q = x > 0 ? 1 : -1, l = q > 0 ? aR : aL, u = (x - l.b[0]) * q * sa - (y - l.b[1]) * ca, o = (x - l.b[0]) * q * ca + (y - l.b[1]) * sa, zz = z - .010, r = Math.hypot(o, zz), out = o * .75 + zz * .65
    const elbow = smax(Math.hypot(u * .8, r) - .076, Math.max(Math.abs(u) - .044, -out + .020), .010), tube = smax(r - (.071 - u * .085), Math.max(Math.abs(u - .135) - .078, -out + .004), .010); return Math.min(elbow, tube) }
  const kn = [near([lR.b[0], .49, .03], .15), near([lL.b[0], .49, .03], .15)], an = [near([lR.c[0], .16, .01], .12), near([lL.c[0], .16, .01], .12)]
  const lg = [lR, lL].map(l => [cone(l.a, l.b, .096, .064), cone(l.b, [l.c[0], .13, .012], .062, .054)]), quad = [lR, lL].map(l => ball([l.a[0] + (l.a[0] > 0 ? .012 : -.012), .735, -.030], [.078, .150, .070])), ham = [lR, lL].map(l => ball([l.a[0], .74, .038], [.066, .130, .056])), calf = [lR, lL].map(l => ball([l.b[0], .375, .040], [.058, .105, .050])), glute = [lR, lL].map(l => ball([l.a[0] * .78, .940, .070], [.082, .085, .066]))
  const pants = (x, y, z) => {
    let d = smin(cone([-.055, .985, .004], [.055, .985, .004], .110, .110)(x, y, z * 1.08), cone([-.05, .91, .012], [.05, .91, .012], .095, .095)(x, y, z), .05)
    const s = x > 0 ? 0 : 1; d = smin(d, smin(lg[s][0](x, y, z), lg[s][1](x, y, z), .03), .04); for (const m of [quad, ham, calf, glute]) d = smin(d, m[s](x, y, z), .035)
    d += folds(x * 1.2, y * .8, z) * (.0016 + .005 * kn[s](x, y, z) + .007 * an[s](x, y, z)); return smax(d, .105 - y, .012)
  }
  const boot = (x, y, z) => { const s = x > 0 ? 1 : -1, l = s > 0 ? lR : lL, c = l.c[0] + s * .004
    let d = smin(cone([c, .10, .025], [c, .175, .018], .052, .055)(x, y, z), cone([c, .068, .02], [c + s * .006, .045, -.135], .046, .036)(x, y, z), .05); d = smin(d, box([c + s * .003, .017, -.055], [.046, .017, .128], .016)(x, y, z), .012)
    return smax(smax(d, y - .185, .008), -y + .001, .004) }
  const glove = (x, y, z) => { const s = x > 0 ? 1 : -1, a = s > 0 ? aR : aL, u = [s * sa, -ca, 0], at = (t, o, zz) => [a.c[0] + u[0] * t + ca * s * o, a.c[1] + u[1] * t + sa * o, a.c[2] + zz]
    let d = smin(cone(at(-.045, 0, 0), at(.01, 0, 0), .043, .036)(x, y, z), cone(at(.03, 0, -.018), at(.03, 0, .018), .027, .027)(x, y, z), .02)
    for (let i = 0; i < 4; i++) { const zz = -.030 + i * .020; d = smin(d, smin(cone(at(.065, .002, zz), at(.10, -.004, zz), .0115, .011)(x, y, z), cone(at(.10, -.004, zz), at(.115, -.032, zz), .011, .0095)(x, y, z), .008), .008) }
    return smin(d, cone(at(.02, -.01, -.03), at(.062, -.028, -.048), .013, .011)(x, y, z), .012) }
  const shell = (x, y0, z) => { const y = y0 - HU; let d = smin(ball([0, 1.672, .004], [.124, .140, .148])(x, y, z), ball([0, 1.600, -.075], [.084, .062, .092])(x, y, z), .05); d = smin(d, ball([0, 1.73, .10], [.07, .018, .075])(x, y, z), .035); return smax(d, 1.548 + .12 * (z + .05) * (z > -.05 ? 1 : 0) - y, .02) }
  const visorCut = (x, y, z) => Math.max(z + .035 - Math.abs(x) * .0, Math.abs(y - HU - (1.672 + (z + .1) * .10)) - .043)
  const helmet = (x, y, z) => smax(shell(x, y, z), -Math.max(visorCut(x, y, z), -(shell(x, y, z) + .010)), .004)
  const visor = (x, y, z) => Math.max(shell(x, y, z) - .0005, z + .030, Math.abs(y - HU - (1.672 + (z + .1) * .10)) - .0445)
  const guard = (x, y, z) => { const q = x > 0 ? 1 : -1, c = (q > 0 ? lR : lL).b[0]
    const cup = ball([c, .512, -.040], [.068, .070, .058])(x, y, z), rim = ball([c, .592, -.034], [.062, .034, .050])(x, y, z), shin = smax(cone([c, .43, -.030], [c, .215, -.018], .054, .042)(x, y, z), y - .438, .010); return smax(Math.min(cup, rim, shin), z + .010, .008) }
  const thigh = (x, y, z) => { const q = x > 0 ? 1 : -1, l = q > 0 ? lR : lL, i = q > 0 ? 0 : 1, d = smin(lg[i][0](x, y, z), quad[i](x, y, z), .035); return smax(d - .016, Math.max(rb(x, y, l.a[0] + q * .022, .735, .062, .094, .030), z + .020 - (x - l.a[0]) * q * .5), .010) }
  const arms = [1, 3, 4, 5, 6], G = {}
  const t = (n, f, lo, hi, h, b, p) => G[n] = skin(surfaceNets(f, lo, hi, h), b, p)
  t('jacket', jacket, [-.66, .87, -.23], [.66, 1.55, .22], .0125, [0, 2, ...arms], 5)
  t('pants', pants, [-.25, .08, -.17], [.25, 1.12, .19], .012, [0, 7, 8, 10, 11], 6)
  t('boots', boot, [-.18, -.01, -.21], [.18, .20, .11], .009, [8, 9, 11, 12], 8)
  t('gloves', glove, [-.66, .90, -.08], [.66, 1.13, .09], .0068, [4, 6], 4)
  t('helmet', helmet, [-.16, 1.52 + HU, -.20], [.16, 1.84 + HU, .20], .0072, [2])
  t('visor', visor, [-.16, 1.58 + HU, -.20], [.16, 1.76 + HU, .0], .0062, [2])
  t('neck', neck, [-.10, 1.38, -.08], [.10, 1.70, .10], .0085, [1, 2], 3)
  t('plates', plate, [-.19, 1.03, -.21], [.19, 1.48, .20], .0078, [0, 1], 9); t('caps', cap, [-.36, 1.24, -.11], [.36, 1.56, .13], .0078, [3, 5], 4)
  t('bracers', bracer, [-.60, .98, -.10], [.60, 1.28, .11], .0078, [4, 6], 4); t('guards', guard, [-.19, .15, -.12], [.19, .65, .02], .0078, [8, 11], 4); t('thighs', thigh, [-.23, .62, -.15], [.23, .85, .03], .0078, [7, 10], 4)
  return GEO = G
}

// change these to dress the riders: gloss 0 = matt cloth, 1 = polished leather and lacquer
export const SKIN = 0xc09179, LOOKS = {
  black: { main: 0x0b0c0e, trim: 0x202327, light: 0x4a4e54, shell: 0x07080a, sole: 0x17181a, pants: 0x0c0d0f, armor: 0x101215, gloss: 1 },
  white: { main: 0xd8d6cf, trim: 0x0f6f8c, light: 0x16181c, pants: 0x23262b, armor: 0x2f8aa3, skin: 0x7a4d36, gloss: 0 },
}

export function riderMaterials(T, look) {
  const gloss = look.gloss ?? 0, shine = (a, b) => a + (b - a) * gloss
  // the weave bends the bones' normal, so the light turns with the rider
  const side = smoothstep(.35, .65, abs(normalGeometry.x)), cloth = (tex, f, k) => { const a = texture(tex, pg.xy.mul(f)).xy, b = texture(tex, pg.zy.mul(f)).xy, d = mix(a, b, side).mul(2).sub(1).mul(k), t = normalize(cross(normalView, cameraViewMatrix.mul(vec4(0, 1, .01, 0)).xyz)); return normalize(normalView.add(t.mul(d.x)).add(cross(normalView, t).mul(d.y))) }
  const C = c => vec3(...new THREE.Color(c).toArray()), main = C(look.main), trim = C(look.trim), light = C(look.light)
  const band = (d, a, b) => smoothstep(a - .001, a + .001, d).mul(smoothstep(b + .001, b - .001, d))
  const J = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.62, .44), clearcoat: shine(0, .5), clearcoatRoughness: .28 })
  { const ax = abs(pg.x), chev = pg.y.sub(ax.mul(.62)), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca)), sleeve = smoothstep(.236, .243, ax.add(pg.y.sub(1.435).mul(-.25).max(0)))
    let c = mix(main, trim, band(chev, 1.205, 1.262)); c = mix(c, light, band(chev, 1.272, 1.288)); c = mix(c, trim, smoothstep(1.418, 1.421, chev.add(ax.mul(1.0))).mul(smoothstep(.10, .102, ax)))
    const cs = mix(mix(main, trim, band(along, .045, .125)), light, band(along, .135, .147).mul(smoothstep(.262, .266, ax))); c = mix(c, cs, sleeve)
    c = mix(c, light, band(pg.y, .930, .936)); const seam = band(ax, .1335, .1355).mul(float(1).sub(sleeve)); J.colorNode = c.mul(seam.mul(-.6).add(1)); J.normalNode = cloth(T.leatherN, 9, .55) }
  const P = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.86, .60), clearcoat: shine(0, .16), clearcoatRoughness: .36 }); { const s = abs(abs(pg.x).sub(.095)), st = smoothstep(.052, .054, s).mul(step(.0, pg.x.abs().sub(.095))).mul(step(pg.y, .93)); P.colorNode = mix(C(look.pants).mul(texture(T.denimD, pg.xy.mul(5)).g.mul(.9).add(.55)), trim, st.mul(band(pg.z, -.018, .012)).mul(.0)); P.normalNode = cloth(T.denimN, 6, .5) }
  const B = new THREE.MeshStandardNodeMaterial({ roughness: shine(.7, .36) }); B.colorNode = mix(mix(vec3(.022), C(look.sole ?? look.light).mul(.8), smoothstep(.034, .031, pg.y)), trim, band(pg.y, .150, .165))
  const G = new THREE.MeshStandardNodeMaterial({ roughness: .75 }), noLeft = uniform(0); { const t = dot(vec2(abs(pg.x).sub(aR.c[0]), pg.y.sub(aR.c[1])), vec2(sa, -ca)); G.colorNode = mix(mix(vec3(.016), trim, band(t, .056, .060)), C(look.skin ?? SKIN), smoothstep(.060, .0605, t)); G.alphaTestNode = float(.5); G.opacityNode = float(1).sub(noLeft.mul(step(pg.x, 0))) }
  const H = new THREE.MeshPhysicalNodeMaterial({ roughness: shine(.35, .24), clearcoat: 1, clearcoatRoughness: .06 }); { const ax = abs(pg.x), a = pg.y.sub(1.70 + HU).add(pg.z.mul(-.45)); let c = mix(look.shell === undefined ? light : C(look.shell), main, smoothstep(.028, .0265, ax)); c = mix(c, trim, band(ax, .031, .042)); c = mix(c, trim, band(a, -.075, -.030).mul(step(.042, ax))); c = mix(c, main, smoothstep(-.082, -.084, a).mul(step(.0, pg.z.add(.2)))); H.colorNode = c }
  const VI = new THREE.MeshPhysicalNodeMaterial({ color: 0x0a0b0f, roughness: .06, metalness: .4, clearcoat: 1, clearcoatRoughness: .02 })
  // polished metal with painted edges
  const metal = paint => { const m = new THREE.MeshPhysicalNodeMaterial({ metalness: .92, roughness: shine(.20, .16), clearcoat: 1, clearcoatRoughness: .03 }); m.colorNode = mix(C(look.armor ?? 0x9aa2ab), trim, paint.clamp()); m.metalnessNode = mix(float(shine(.92, .55)), float(shine(.35, .9)), paint.clamp()); m.envMapIntensity = 1.5; return m }
  const ax = abs(pg.x), along = dot(vec2(ax.sub(SH), pg.y.sub(1.435)), vec2(sa, -ca))
  const S = new THREE.MeshPhysicalNodeMaterial({ color: look.skin ?? SKIN, roughness: .52, sheen: .3 })
  const plates = metal(band(pg.y, 1.262, 1.300).mul(step(pg.z, 0)).add(band(ax, 0, .008).mul(step(0, pg.z)))), caps = metal(band(along, .036, .070)), bracers = metal(band(along, .455, .485)), K = metal(band(pg.y, .572, .60)), thighs = metal(band(pg.y, .655, .672))
  return { noLeft, jacket: J, pants: P, boots: B, gloves: G, helmet: H, visor: VI, guards: K, neck: S, plates, caps, bracers, thighs }
}

export class RiderMesh {
  constructor(scene, mats) {
    this.group = new THREE.Group(); scene.add(this.group)
    this.bones = PARTS.map(p => { const b = new THREE.Bone(); b.position.set(...p.a); this.group.add(b); return b })
    const inv = PARTS.map(p => new THREE.Matrix4().makeTranslation(-p.a[0], -p.a[1], -p.a[2])), sk = new THREE.Skeleton(this.bones, inv), G = build()
    this.noLeft = mats.noLeft; this.meshes = Object.keys(G).map(k => { const m = new THREE.SkinnedMesh(G[k], mats[k]); m.bind(sk, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.group.add(m); return m })
  }
  /** pose: arrays of joint positions and rotations in world space */
  apply(pose) { this.bones.forEach((b, i) => { b.position.copy(pose.p[i]); b.quaternion.copy(pose.q[i]) }) }
}
export const newPose = () => ({ p: PARTS.map(p => V(...p.a)), q: PARTS.map(() => new THREE.Quaternion()) })

// ---------------------------------------------------------------- pose
const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), t1 = V(0, 0, 0), t2 = V(0, 0, 0), t3 = V(0, 0, 0)
const basis = (m, d, pole) => { t2.crossVectors(d, pole).normalize(); t3.crossVectors(t2, d).normalize(); return m.makeBasis(d, t3, t2) }
const REST = {}
function aim(q, i, d, pole) { // turn part i so its rest direction points along d, with its bend side toward pole
  const p = PARTS[i]; if (!REST[i]) { const dir = V(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]).normalize(), po = /arm/.test(p.n) ? V(0, 0, 1) : V(0, 0, -1); REST[i] = basis(new THREE.Matrix4(), dir, po).clone().invert() }
  return q.setFromRotationMatrix(basis(m4, d, pole).multiply(REST[i]))
}
/** two-bone reach; returns the middle joint */
function reach(a, c, l1, l2, pole, mid) {
  t1.subVectors(c, a); let d = t1.length(); const m = (l1 + l2) * .998; if (d > m) { c.copy(a).addScaledVector(t1, m / d); d = m } t1.normalize()
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); t2.copy(pole).addScaledVector(t1, -pole.dot(t1)).normalize()
  return mid.copy(a).addScaledVector(t1, x).addScaledVector(t2, h)
}
const E = new THREE.Euler(), Q = (q, x, y, z, o = 'YXZ') => q.setFromEuler(E.set(x, y, z, o))

/** Turns the ride state into a body. Holds its own springs so the rider lags, dips and swings. */
export class Poser {
  constructor() { this.pose = newPose(); this.prev = newPose(); this.s = { lean: 0, crouch: .25, sit: 0, roll: 0, tuck: 0, dip: 0, dipV: 0, sway: 0, swayV: 0, look: 0, fl: 0 }; this.t = Math.random() * 10; this.dt = 1 / 60; this.hold = 0; this.wrist = V(0, 0, 0) }
  update(r, dt) {
    const s = this.s, sp = r.spec, P = this.pose, k = Math.min(1, r.v / 22), wob = r.wobble; this.t += dt; this.dt = dt
    for (let i = 0; i < PARTS.length; i++) { this.prev.p[i].copy(P.p[i]); this.prev.q[i].copy(P.q[i]) }
    const acc = r.lean                                                                    // -1 full brake .. +1 full punch
    s.lean = damp(s.lean, acc > 0 ? acc * .36 : acc * .10, 7, dt); s.sit = damp(s.sit, Math.max(0, -acc), 6, dt); s.tuck = damp(s.tuck, Math.max(0, acc) * .8 + k * .35, 4, dt)
    s.crouch = damp(s.crouch, .16 + k * .22 + Math.max(0, acc) * .34 + s.sit * .55 + Math.abs(r.roll) * .35 + wob * .25, 7, dt)
    s.roll = damp(s.roll, r.roll, 12, dt); s.look = damp(s.look, clamp(r.yawRate * .55, -.7, .7), 5, dt)
    s.dipV += (-(s.dip) * 190 - s.dipV * 17 - r.bump * 26) * dt; s.dip = clamp(s.dip + s.dipV * dt, -.09, .16)
    s.swayV += ((r.roll - s.sway) * 70 - s.swayV * 9) * dt; s.sway += s.swayV * dt
    s.fl = damp(s.fl, r.airborne ? 1 : 0, 8, dt)
    const shake = wob * wob * .10, w1 = Math.sin(r.wobPhase), w2 = Math.sin(r.wobPhase - 1.1)

    const yaw = this.yaw ||= new THREE.Quaternion(); Q(yaw, 0, -r.heading, 0)
    const wq = this.wq ||= new THREE.Quaternion(), wl = Q(new THREE.Quaternion(), -r.pitch, -r.wheelYaw, -(r.wheelRoll))
    wq.copy(yaw).multiply(wl); r.wheelQ = wq
    const L = (x, y, z) => V(x, y, z), sq = r.squash
    // feet, on the pedals, a little forward of the axle
    const ph = sp.pedal.height - sq, foot = sd => L(sd * (sp.pedal.x - .005), ph, -.022).applyQuaternion(wl)
    const fR = foot(1), fL = foot(-1), mid = fR.clone().add(fL).multiplyScalar(.5)
    const up = L(0, 1, 0).applyQuaternion(wl)
    const anR = fR.clone().addScaledVector(up, .087).add(L(0, 0, .055)), anL = fL.clone().addScaledVector(up, .087).add(L(0, 0, .055))
    // hips: over the pedals along the lean, back and low when braking
    const broll = s.roll * .82 + w2 * shake * .5, h = lerp(.925, .60, clamp(s.crouch)) - s.dip + s.fl * .05
    const hip = L(0, h, .015 + s.sit * .30 + s.tuck * .03).applyQuaternion(Q(new THREE.Quaternion(), -s.lean * .62, 0, -broll)).add(mid)
    const tor = clamp(.10 + s.tuck * .70 + s.sit * .62 + k * .16 + s.crouch * .22, 0, 1.25), twist = s.look * .35 + Math.sin(this.t * .9) * .02
    const qp = Q(P.q[0], -(tor * .42), -twist * .4, -broll * .9), qc = Q(P.q[1], -tor, -twist, -(broll * .62 + (s.roll - s.sway) * .5) + w1 * shake * .6)
    P.p[0].copy(hip)
    const waist = L(0, .13, .008).applyQuaternion(qp).add(hip); P.p[1].copy(waist)
    const on = (q, i, o) => L(PARTS[i].a[0] - o[0], PARTS[i].a[1] - o[1], PARTS[i].a[2] - o[2]).applyQuaternion(q), ca0 = PARTS[1].a
    P.p[2].copy(on(qc, 2, ca0).add(waist)); Q(P.q[2], clamp(-tor * .22 - .05, -.5, .3) - this.hold * .42, -s.look * 1.0 - twist * .2, -broll * .35)
    // legs
    for (const [i, sd, an] of [[7, 1, anR], [10, -1, anL]]) {
      const a = P.p[i].copy(L(PARTS[i].a[0], PARTS[i].a[1] - PARTS[0].a[1], 0).applyQuaternion(qp).add(hip)), knee = L(0, 0, 0), into = s.roll * sd
      reach(a, an, LEN.th, LEN.sh, L(sd * (.24 + s.sit * .18 + clamp(into, 0, 1) * .30), .1, -1), knee)
      P.p[i + 1].copy(knee); P.p[i + 2].copy(an)
      const fwd = L(sd * .15, 0, -1).applyQuaternion(qp); aim(P.q[i], i, L(0, 0, 0).subVectors(knee, a).normalize(), fwd); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(an, knee).normalize(), fwd)
      P.q[i + 2].copy(wl).multiply(Q(new THREE.Quaternion(), 0, -sd * .10, 0))
    }
    // arms: loose and wide; back when punching, forward when braking, up on the outside of a carve
    for (const [i, sd] of [[3, 1], [5, -1]]) {
      const a = P.p[i].copy(on(qc, i, ca0).add(waist)), out = clamp(-s.roll * sd * 1.5, -1, 1), n1 = Math.sin(this.t * 1.3 + sd) * .012, fl = w1 * shake * 1.6 * sd
      let hand = L(sd * (.27 + s.tuck * .02 + s.sit * .10 + Math.abs(out) * .10 + wob * .16 + s.fl * .15), -.36 + s.tuck * .05 + s.sit * .20 + out * .26 + n1 + fl + wob * .14 + s.fl * .2, -.12 + s.tuck * .34 - s.sit * .30 - out * .05)
      hand.applyQuaternion(Q(new THREE.Quaternion(), -tor * .35, -twist, -broll * .5)).add(a); const po = L(sd * .75, -.25, .9)
      if (sd < 0 && this.hold > 0) { hand.lerp(this.wrist, this.hold); po.lerp(L(-.75, -.8, .25), this.hold) }        // checking the phone
      const elb = L(0, 0, 0); reach(a, hand, LEN.ua, LEN.fa, po, elb); P.p[i + 1].copy(elb); if (sd < 0) this.reached = hand; aim(P.q[i], i, L(0, 0, 0).subVectors(elb, a).normalize(), po); aim(P.q[i + 1], i + 1, L(0, 0, 0).subVectors(hand, elb).normalize(), po)
    }
    for (let i = 0; i < PARTS.length; i++) { P.p[i].applyQuaternion(yaw); P.p[i].x += r.x; P.p[i].y += r.y; P.p[i].z += r.z; P.q[i].premultiply(yaw) }
    return P
  }
}
