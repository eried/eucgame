// Grass that stands, in the town: lawns by the houses, longer grass where nobody mows. Only round the eye: one clump for every cell of a net that moves along with you, and a cell is worked out once, when it comes into the net.
import * as THREE from 'three/webgpu'
import { attribute, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, cos, cross, float, fract, max, mix, normalize, positionGeometry, screenSize, sin, smoothstep, texture, time, uniform, varying, vec2, vec3 } from 'three/tsl'
import * as R from './streets.js'
import { rng, noise, smooth, clamp, lerp } from './util.js'
import { GRASS, SNOW } from './season.js'
import { LIT } from './sky.js'
import { LeafMaterial } from './leaf.js'

const T = R.TILE, hash2 = (i, j, k) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 - 54321) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296 }

/** edgeAt(x, z): how far from the nearest street in metres, is there no pavement, how bright is the lamp; null where no square stands. solids(x, z): hard things near by */
export function makeLawn(scene, tex, { edgeAt, solids }) {
  const C = .50, N = 84, RAD = C * N / 2 - C, BL = 15, MOST = 1100      // cells worked out in one picture at most
  // a clump of bent blades. position: foot and height, b: how far it leans there, which side of the blade, its tone; k: 0 at the foot, 1 at the tip
  const q = rng(21), P = [], B = [], K = [], I = []; for (let i = 0; i < BL; i++) { const a = q() * 6.283, d = Math.sqrt(q()) * C * .86, bx = Math.cos(a) * d, bz = Math.sin(a) * d, h = .5 + q() * .6, t = q() * 6.283, bend = h * (.15 + q() * q() * .8), dx = Math.cos(t) * bend, dz = Math.sin(t) * bend, v = P.length / 3, hue = q(); for (const [k, w] of [[0, .8], [.55, 1]]) for (const s of [-1, 1]) { P.push(bx, h * k * (1 - .12 * k), bz); B.push(dx * k * k, dz * k * k, s * w, hue); K.push(k) } P.push(bx, h * .88, bz); B.push(dx, dz, 0, hue); K.push(1); I.push(v, v + 1, v + 2, v + 1, v + 3, v + 2, v + 2, v + 3, v + 4) }
  const g = new THREE.InstancedBufferGeometry(), A = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 4), 4), E = new THREE.InstancedBufferAttribute(new Float32Array(N * N * 2), 2)
  for (const [n, l, s] of [['position', P, 3], ['b', B, 4], ['k', K, 1]]) g.setAttribute(n, new THREE.Float32BufferAttribute(l, s)); g.setIndex(I); g.setAttribute('q', A); g.setAttribute('e', E); g.instanceCount = 0

  const m = new LeafMaterial({ side: THREE.DoubleSide, name: 'lawn' }, vec3(.95, 1, .5)), at = attribute('q', 'vec4'), e = attribute('e', 'vec2'), b = attribute('b', 'vec4'), k = attribute('k', 'float'), O = uniform(new THREE.Vector3()), foot = at.xyz.add(O), far = foot.sub(cameraPosition).length(), low = mix(float(.62), float(1), GRASS) /* last year's grass lies flat after the snow */.mul(smoothstep(.62, .25, SNOW)), mine9 = fract(at.w.mul(7.31)).sqrt().mul(.62).add(.38).mul(RAD) /* every clump has its own distance at which it sinks into the ground: all at one they ended in a ring */, tall = e.x.mul(smoothstep(mine9, mine9.mul(.72), far)).mul(low), c = cos(at.w), s = sin(at.w), turn = v => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c)))
  const p = turn(vec2(positionGeometry.x, positionGeometry.z)), lean = turn(b.xy).mul(tall), gust = sin(time.mul(2.1).add(foot.x.mul(.35)).add(foot.z.mul(.22))).add(sin(time.mul(5.3).add(at.w.mul(9))).mul(.35)).mul(.12).mul(k.mul(k)).mul(tall), eye = cameraPosition.sub(foot), pixel = far.div(cameraProjectionMatrix.element(1).element(1).mul(screenSize.y)), half = max(mix(float(.0014), float(.0028), b.w), pixel.mul(.62)).mul(b.z).mul(smoothstep(.006, .03, tall)), across = normalize(vec3(eye.z, 0, eye.x.negate()))
  m.positionNode = at.xyz.add(vec3(p.x.add(lean.x).add(gust), positionGeometry.y.mul(tall).sub(.012), p.y.add(lean.y).add(gust.mul(.5)))).add(across.mul(half))
  const up = normalize(vec3(lean.x, tall.add(.05).mul(1.4), lean.y)); m.normalNode = m.corner = cameraViewMatrix.transformDirection(normalize(varying(up)))
  /* the very colours of the ground it stands on (town.js), darker at the foot, lighter towards the tip */
  const w = foot.xz, n9 = d => texture(tex.noise, w.mul(1 / d)).level(0), tone = texture(tex.strawD, w.mul(1 / 2.6)).level(3).rgb.mul(mix(vec3(.50, .49, .39), mix(vec3(.24, .50, .13), vec3(.36, .53, .17), smoothstep(.35, .65, n9(17).g.mul(.5).add(b.w.mul(.5)))).mul(mix(.8, 1.15, n9(90).b)), GRASS))
  m.colorNode = varying(tone.mul(mix(float(.62), float(1.55), k)).mul(b.w.mul(.4).add(.8))); m.emissiveNode = m.colorNode.mul(varying(vec3(1, .66, .37).mul(e.y).mul(LIT).mul(1.5)))
  const o = new THREE.Mesh(g, m); o.name = 'lawn'; o.frustumCulled = false; o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o)

  // ---- the net
  const KI = new Int32Array(N * N).fill(1e9), KJ = new Int32Array(N * N), V = new Float32Array(N * N * 6), last = { i: 1e9, j: 0 }; let homes = [], hx = 1e9, hz = 0, open = true
  const houses = (x, z) => { hx = x; hz = z; homes = []; const r = RAD + 14, i = Math.floor(x / T), j = Math.floor(z / T); for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const h of R.HOUSES.get(R.key(i + a, j + c)) || []) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let n = 0; n < h.p.length; n += 2) { x0 = Math.min(x0, h.p[n]); x1 = Math.max(x1, h.p[n]); z0 = Math.min(z0, h.p[n + 1]); z1 = Math.max(z1, h.p[n + 1]) } if (x1 > x - r && x0 < x + r && z1 > z - r && z0 < z + r) homes.push([x0, x1, z0, z1, h.p]) } }
  /** metres to the nearest house, by its box; -1 inside its walls */
  const home = (x, z) => { let best = 99; for (const [x0, x1, z0, z1, l] of homes) { const d = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); if (d < best) best = d; if (d > .2) continue; let odd = false; for (let i = 0, j = l.length - 2; i < l.length; j = i, i += 2) { const ax = l[j], az = l[j + 1], bx = l[i], bz = l[i + 1]; if (az > z !== bz > z && x < (bx - ax) * (z - az) / (bz - az) + ax) odd = !odd; const u = bx - ax, v = bz - az, t = clamp(((x - ax) * u + (z - az) * v) / (u * u + v * v || 1), 0, 1); if (Math.hypot(ax + u * t - x, az + v * t - z) < .16) return -1 } if (odd) return -1 } return best }
  const grow = (n, i, j) => { const r = hash2(i, j, 1), x = (i + r) * C, z = (j + hash2(i, j, 2)) * C; V[n * 6 + 4] = 0; const d = edgeAt(x, z); if (!d) return false; if (d[0] < (d[1] ? .25 + r * .7 : 2.34 + r * .1)) return true; const y = R.ground(x, z); if (y < 1.3) return true; const sx = R.ground(x + .5, z) - y, sz = R.ground(x, z + .5) - y; if (sx * sx + sz * sz > .16) return true; const near = home(x, z); if (near < 0 || solids(x, z)) return true
    const wild = smooth(.44, .66, noise(x * .06 + 9, z * .06 + 4)) * smooth(5, 13, near) * (d[1] ? 1 : smooth(2.6, 5, d[0])), patch = noise(x * .31, z * .31 + 50); V[n * 6] = x; V[n * 6 + 1] = y; V[n * 6 + 2] = z; V[n * 6 + 3] = r * 6.283; V[n * 6 + 4] = lerp(.052, .30, wild) * (.65 + patch * .7); V[n * 6 + 5] = d[2]; return true }
  return {
    mesh: o,
    /** eye: where the lens is; whole: everything is shown once, before the ride */
    show(eye, whole) {
      const on = whole || SNOW.value < .6; o.visible = on; if (!on) return; const i0 = Math.floor(eye.x / C), j0 = Math.floor(eye.z / C); if (i0 === last.i && j0 === last.j && !open) return
      if (Math.hypot(eye.x - hx, eye.z - hz) > 9) houses(eye.x, eye.z); last.i = i0; last.j = j0; open = false; const H = N / 2, ox = Math.round(eye.x / 64) * 64, oz = Math.round(eye.z / 64) * 64, R2 = RAD * RAD; let left = MOST, c = 0
      for (let j = j0 - H; j < j0 + H; j++) for (let i = i0 - H; i < i0 + H; i++) { const n = (j % N + N) % N * N + (i % N + N) % N; if (KI[n] !== i || KJ[n] !== j) { if (left <= 0) { open = true; continue } left--; if (grow(n, i, j)) { KI[n] = i; KJ[n] = j } else { open = true; continue } } const v = n * 6; if (!V[v + 4]) continue; const x = V[v] - eye.x, z = V[v + 2] - eye.z, d2 = x * x + z * z; if (d2 > R2) continue
        A.array[c * 4] = V[v] - ox; A.array[c * 4 + 1] = V[v + 1]; A.array[c * 4 + 2] = V[v + 2] - oz; A.array[c * 4 + 3] = V[v + 3]; E.array[c * 2] = V[v + 4]; E.array[c * 2 + 1] = V[v + 5]; c++ }
      O.value.set(ox, 0, oz); o.position.set(ox, 0, oz); o.updateMatrix(); o.updateMatrixWorld(true); g.instanceCount = c; for (const [t, s] of [[A, 4], [E, 2]]) { t.clearUpdateRanges(); t.addUpdateRange(0, Math.max(1, c) * s); t.needsUpdate = true }
    },
    count: () => g.instanceCount
  }
}
