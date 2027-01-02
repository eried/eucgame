// Sky, sun, haze and the two shadow maps: one big map baked once for the still world, one small map that follows the rider.
import { tries } from './util.js'
import * as R from './road.js'
const { WINTER, TOWN } = R
import { AURORA } from './settings.js'
import { CLOUD } from './season.js'
import { Aurora } from './aurora.js'
import * as THREE from 'three/webgpu'
import { Fn, float, vec2, vec3, vec4, color, uniform, texture, positionWorld, cameraPosition, normalize, dot, pow, max, min, mix, exp, smoothstep, saturate, time, varying, fog, equirectUV, positionLocal, shadow, length, clamp, abs, screenUV, sin, step, reference } from 'three/tsl'

/** the picture of the northern lights, for the sea to mirror */
export let NORTH = null
/** the town has a whole day. night: 0 noon, 1 as dark as it gets. green: the northern lights at this moment, what they throw on the snow */
export const NIGHT = uniform(0), GREEN = uniform(0), DIM = uniform(1), DAY = uniform(0), GOLDEN = uniform(0), LIT = uniform(1)      // DAY: the sun is up, GOLDEN: it stands low, LIT: the street lamps burn
const PHOTO = .672, AZ = PHOTO - .50, EL = 13.5 * Math.PI / 180  // PHOTO: where the sky picture is brightest. The whole sky is turned so the sun stands ahead at the start and again on the long stretches
const TURN = (PHOTO - AZ) / (Math.PI * 2)   // the pictures turn with it
export const SUN = new THREE.Vector3(Math.cos(EL) * Math.cos(AZ), Math.sin(EL), Math.cos(EL) * Math.sin(AZ))
export const sunDir = uniform(SUN)
const FIRST = SUN.clone(), RAD = Math.PI / 180
/** where the light comes from in the town, by the height and the direction of the sun in degrees; null: at home, the light of the pictures. Below the horizon it stays a soft light from where the sun is */
export function setSun(el, az) { if (el === null) return SUN.copy(FIRST); const e = Math.max(el, 6 + 44 * THREE.MathUtils.smoothstep(-el, -1, 4)) * RAD, a = az * RAD; return SUN.set(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)) }
export const STATIC = 2 // layer of everything that never moves
export const NEAR = 3 // layer of what the small, sharp shadow map draws: not the land, the big map has it

/** haze colour looking along a direction: warm toward the sun, blue-grey away from it */
export const hazeColor = Fn(([dir]) => {
  if (WINTER) { const to = (TOWN ? dot(dir.xz, normalize(sunDir.xz)) : dir.z).div(length(dir.xz).max(.01)).mul(.5).add(.5), rim = mix(vec3(.205, .275, .405), vec3(.74, .47, .40), pow(to.max(0), 6).mul(.85)), noon = TOWN ? mix(rim, mix(vec3(.50, .63, .80), vec3(1.05, .74, .46), pow(to.max(0), 5).mul(GOLDEN).mul(.85)), DAY) : rim; return TOWN ? mix(noon, vec3(.030, .038, .062), NIGHT).add(vec3(.004, .030, .018).mul(GREEN)) : noon }              // the polar night at noon: blue, and a pink rim in the south where the sun stays below the hills
  const c = saturate(dot(dir, sunDir))
  return mix(vec3(.50, .60, .72), vec3(.95, .80, .62), pow(c, 2.5).mul(.85)).add(vec3(1.5, .95, .48).mul(pow(c, 14).mul(.55)))
})
/** share of haze between the camera and a point; thicker low down */
/** ?air: no haze, for the pictures of the tracks from above */
const AIR = !!globalThis.location && new URLSearchParams(location.search).has('air')
export const hazeAmount = Fn(([p]) => {
  if (AIR) return float(0)
  if (TOWN) { const l = length(p.sub(cameraPosition)), t = mix(l, l.sub(3000).div(.15).add(3000), step(3000, l)), y = cameraPosition.y.add(p.y.sub(cameraPosition.y).mul(t.div(l.max(1)))), a = min(cameraPosition.y, y).max(0), b = max(max(cameraPosition.y, y), a.add(1)), thin = exp(a.div(-110)).sub(exp(b.div(-110))).mul(110).div(b.sub(a)); return float(1).sub(exp(t.sub(10).max(0).mul(thin.mul(-.00078).sub(.00002)))) }      // frost lies over the water, the mountains stand out of it. Beyond 3 km things are drawn closer than they are (farland.js)
  if (WINTER) return float(1).sub(exp(length(p.sub(cameraPosition)).sub(10).max(0).mul(-.0017)))                               // cold clear air with a little frost in it
  const d = length(p.sub(cameraPosition)), h = p.y.add(cameraPosition.y).mul(.5).sub(12).max(0)
  const glow = pow(saturate(dot(normalize(p.sub(cameraPosition)), sunDir)), 3)                       // air lights up toward the sun
  return float(1).sub(exp(d.mul(-.00042).mul(mix(float(1), float(2.0), glow)).mul(exp(h.mul(-.006)).mul(1.0).add(.18))))
})

/** what shiny things mirror. In winter an even blue sky over wet ground, worked out here; else a picture that matches the visible sky, with golden hills below the horizon instead of pale haze (made by tools/pack-art.mjs: the square root of the light, 255 = 3) */
async function mirrored() {
  const ONE = half1(1); let W = 512, H = 256, d
  if (WINTER) { d = new Uint16Array(W * H * 4); const mix3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k)
    for (let y = 0, i = 0; y < H; y++) { const e = Math.sin((90 - (y + .5) / H * 180) * Math.PI / 180), up = mix3([.27, .33, .46], [.09, .14, .27], THREE.MathUtils.smoothstep(e, .02, .8)), c = mix3(up, [.085, .095, .125], THREE.MathUtils.smoothstep(-e, 0, .12)).map(half1); for (let x = 0; x < W; x++, i += 4) { d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = ONE } } }
  else { const p = await tries(() => new THREE.ImageLoader().loadAsync('assets/mirror.webp')), cv = document.createElement('canvas'); W = cv.width = p.width; H = cv.height = p.height; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(p, 0, 0); const px = g.getImageData(0, 0, W, H).data; d = new Uint16Array(W * H * 4); const light = i => (px[i] / 255) ** 2 * 3; for (let i = 0; i < d.length; i += 4) { const a = light(i), b = light(i + 1), c = light(i + 2), m = .21 * a + .72 * b + .07 * c, k = c > a ? .34 : 0 /* the blue half of the sky a little greyer: in every shadow a white line turned turquoise */; d[i] = half1(a + (m - a) * k); d[i + 1] = half1(b + (m - b) * k); d[i + 2] = half1(c + (m - c) * k); d[i + 3] = ONE } }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.flipY = true; t.mapping = THREE.EquirectangularReflectionMapping; t.needsUpdate = true; return t
}
const half1 = v => THREE.DataUtils.toHalfFloat(v)

/** the visible sky along d: the photo (top 2176 of 4096 rows) and a haze band on the horizon */
export const look = (t, d) => { if (WINTER) return mix(hazeColor(d), TOWN ? mix(mix(vec3(.050, .095, .215), mix(vec3(.105, .235, .55), vec3(.12, .20, .40), GOLDEN), DAY), vec3(.0045, .0085, .022), NIGHT) : vec3(.050, .095, .215), smoothstep(-.02, .62, d.y)); const u = equirectUV(d).add(vec2(TURN, 0)), v = u.y.oneMinus().mul(4096 / 2176); return mix(pow(texture(t, vec2(u.x, v.clamp(.001, .985).oneMinus())).level(0).rgb, vec3(1.12)).mul(1.35), hazeColor(d), exp(max(d.y, 0).mul(-9)).mul(.72)) }

export async function makeSky(scene, renderer, load, grain, fine) {
  const [tex, hdr] = await Promise.all([WINTER ? new THREE.CanvasTexture(document.createElement('canvas')) /* the winter sky is worked out in look() */ : load('assets/sky.avif', true), mirrored()]); tex.wrapS = THREE.RepeatWrapping; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter
  scene.environment = hdr; scene.environmentRotation.y = AZ - PHOTO; scene.environmentIntensity = .76
  const soft0 = WINTER ? new THREE.HemisphereLight(0x9db6ea, 0x565c70, .62) : new THREE.HemisphereLight(0xa8c2e6, 0x7a6440, .34); scene.add(soft0)         // soft light only, no mirror image

  const m = new THREE.NodeMaterial(); m.side = THREE.BackSide; m.depthWrite = false; m.fog = false
  const specks = TOWN ? await grain() : null, north = TOWN && AURORA > 0 ? new Aurora(renderer, specks, fine ? { steps: 34, part: 3 } : { steps: 26, part: 4 }) : null; NORTH = north
  m.colorNode = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition))
    const s = saturate(dot(d, sunDir))
    const hot = vec3(1.0, .72, .42).mul(pow(s, 90).mul(.9)).add(vec3(1.0, .82, .58).mul(pow(s, 900).mul(8))).add(vec3(1, .90, .74).mul(pow(s, 9000).mul(9))).add(vec3(1, .9, .72).mul(smoothstep(.99995, .99998, s).mul(160)))
    if (TOWN) { // stars: one in a few of the little boxes the sky is cut into, and the lights in front of them
      const g = d.mul(150), c = g.floor(), h = c.dot(vec3(127.1, 311.7, 74.7)).sin().mul(43758.5453).fract(), e = h.mul(91.7).fract(), at = vec3(e, h.mul(57.3).fract(), h.mul(23.9).fract()).mul(.5).add(.25), star = smoothstep(.17, .03, length(g.fract().sub(at))).mul(step(.982, h)).mul(e.mul(e).mul(1.5).add(.12)).mul(sin(time.mul(e.mul(3).add(2)).add(h.mul(900))).mul(.22).add(.78)).mul(smoothstep(.45, 1, NIGHT)).mul(smoothstep(.04, .3, d.y))
      const cp = d.xz.div(d.y.max(.0).add(.16)), n1 = texture(specks, cp.mul(.075).add(time.mul(vec2(.0011, .0006)))).level(0), n2 = texture(specks, cp.mul(.31).add(time.mul(vec2(.0019, .0004)))).level(0), puff = n1.r.mul(.62).add(n2.g.mul(.30)).add(texture(specks, cp.mul(1.15)).level(0).b.mul(.08)), cloud = smoothstep(mix(.66, .42, CLOUD), mix(.80, .62, CLOUD), puff).mul(smoothstep(.015, .20, d.y)).mul(DAY).mul(.88), lightC = mix(mix(vec3(.62, .68, .78), vec3(1.15, 1.16, 1.18), smoothstep(.80, .50, puff)), vec3(1.25, .86, .62), GOLDEN.mul(.6)).mul(pow(s, 6).mul(.7).add(.92)), base = mix(look(tex, d), lightC, cloud).add(hot.mul(DAY).mul(cloud.mul(.93).oneMinus()))
      return vec4(base.add(vec3(.80, .88, 1).mul(star)).add(north ? north.at(screenUV) : 0), 1) }
    return vec4(WINTER ? look(tex, d) : look(tex, d).add(hot), 1)
  })()
  const dome = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 24), m); dome.frustumCulled = false; dome.renderOrder = 10
  scene.add(dome)
  // far hills fade into the sky that is behind them: the same picture, very small and soft
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 68; const g2 = cv.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(tex.image, 0, 0, 128, 68)
  const soft = new THREE.CanvasTexture(cv); soft.colorSpace = THREE.SRGBColorSpace; soft.wrapS = THREE.RepeatWrapping; soft.generateMipmaps = false; soft.minFilter = THREE.LinearFilter
  const fd = normalize(positionWorld.sub(cameraPosition))
  scene.fogNode = fog(look(soft, normalize(vec3(fd.x, max(fd.y, .012), fd.z))).add(vec3(1, .72, .42).mul(pow(saturate(dot(fd, sunDir)), 90).mul(WINTER ? 0 : .9))), hazeAmount(positionWorld))
  const col = [new THREE.Color(0x9db6ea), new THREE.Color(.10, .17, .36), new THREE.Color(.10, 1, .48), new THREE.Color(1, .86, .68) /* by day warm: the sky of the picture is deep blue, and tarmac in the shade was a pool of water */], low = [new THREE.Color(0x565c70), new THREE.Color(.05, .06, .10)]; let was = -9
  return { dome, tex, soft: soft0, north,
    /** the light of this moment. el: height of the sun in degrees; null: at home, where the time of day does not count. Returns how dark it is, 0 to 1 */
    light(el, camera, dt, w, h) {
      const up = el === null ? 0 : THREE.MathUtils.smoothstep(el, -2, 8); DAY.value = up; GOLDEN.value = 1 - THREE.MathUtils.smoothstep(el ?? 0, 5, 20); LIT.value = el === null ? 1 : 1 - THREE.MathUtils.smoothstep(el, -2, 3)
      const n = el === null ? 0 : 1 - THREE.MathUtils.smoothstep(el, -11, -3.4), g = north && el !== null ? north.draw(camera, AURORA * THREE.MathUtils.smoothstep(-el, 8.5, 13), dt, w, h) : 0
      NIGHT.value = n; GREEN.value = g * n; DIM.value = 1 - .80 * n; soft0.intensity = .62 * (1 - .66 * n) + .25 * g * n + 1.9 * up; soft0.color.lerpColors(col[0], col[1], n).lerp(col[3], up).lerp(col[2], Math.min(.46, g * n * .40)); soft0.groundColor.lerpColors(low[0], low[1], n)
      const now = n - up; if (Math.abs(now - was) > .002 || (now !== was && (now === 0 || now === 1))) { was = now; scene.environmentIntensity = .76 * (1 - .80 * n) * (1 + .95 * up) } return n
    } }
}

class Proxy extends THREE.Object3D { constructor() { super(); this.target = new THREE.Object3D() } }

export function makeSun(scene, { near = 2048, far = 8192 } = {}, noise = null) {
  const sun = WINTER ? new THREE.DirectionalLight(0xc3cdf0, .42) : new THREE.DirectionalLight(0xffc98f, 7.4); sun.castShadow = true
  scene.add(sun, sun.target)
  const mk = (w, h, r, t, n, f) => {
    const p = new Proxy(); p.castShadow = true
    const s = new THREE.DirectionalLight().shadow; s.mapSize.set(w, h); Object.assign(s.camera, { left: -r, right: r, top: t, bottom: -t, near: n, far: f }); s.camera.updateProjectionMatrix()
    p.shadow = s; scene.add(p, p.target); return p
  }
  // the big map lies along the road as the sun sees it: 20 cm a texel, fine enough for the shadow of a rail or a post
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(), up = new THREE.Vector3().crossVectors(SUN, right), q = new THREE.Vector3(), fine = far >= 8192, mid = new THREE.Vector3(), reach = [1e9, -1e9, 1e9, -1e9]
  // just as big as the track needs, with 60 m of land on both sides: past its edge everything would count as lit
  if (!TOWN) { const f = {}, v = new THREE.Vector3(); for (let s = 0; s < R.N; s += 4) { R.frame(s, f); for (const l of [-60, 0, 60]) { v.set(f.x - f.tz * l, 0, f.z + f.tx * l); v.y = R.height(v.x, v.z); const a = v.dot(right), b = v.dot(up); reach[0] = Math.min(reach[0], a); reach[1] = Math.max(reach[1], a); reach[2] = Math.min(reach[2], b); reach[3] = Math.max(reach[3], b + 14) } } mid.addScaledVector(right, (reach[0] + reach[1]) / 2).addScaledVector(up, (reach[2] + reach[3]) / 2) }
  const nw = Math.round(near * .46) * 4, nh = Math.round(near * .1325) * 4, texel = 54 / near, HW = nw * texel / 2, HH = nh * texel / 2, N = mk(nw, nh, HW, HH, 1, 136), F = TOWN ? mk(far, fine ? far / 4 : far / 2, 210, 150, 1, 1300) : mk(far, fine ? far / 4 : far / 2, (reach[1] - reach[0]) / 2 + 4, (reach[3] - reach[2]) / 2 + 4, 1, 2600)
  N.shadow.bias = -.00021; N.shadow.camera.layers.set(NEAR); N.shadow.normalBias = .03; N.shadow.radius = 1.6
  // five fixed points round every place, each already the mean of four: the engine turns them by a grain of its own, and that lay in every half shade as a woven net
  /* leaves and blades of grass are smaller than that softness: one look is enough there, and they are most of what a phone draws in a wood */
  const calm = Fn(({ depthTexture, shadowCoord, shadow: s }, b) => { if (b.material?.isLeaf) return texture(depthTexture, shadowCoord.xy).compare(shadowCoord.z).mul(.80).add(.20) /* leaves hand the light on to one another: a crown was half yellow, half black */; const k = reference('radius', 'float', s).div(reference('mapSize', 'vec2', s)); return [[0, 0], [.72, .27], [-.27, .72], [-.72, -.27], [.27, -.72]].reduce((a, [x, y]) => a.add(texture(depthTexture, shadowCoord.xy.add(k.mul(vec2(x, y)))).compare(shadowCoord.z)), float(0)).div(5) })
  N.shadow.filterNode = F.shadow.filterNode = calm
  F.shadow.bias = fine ? -.000154 : -.00021; F.shadow.normalBias = fine ? .14 : .15; F.shadow.radius = fine ? 1.4 : 1.2
  F.shadow.camera.layers.set(STATIC); F.shadow.autoUpdate = false; F.shadow.needsUpdate = true
  if (TOWN) F.shadow.normalBias = .16
  F.position.copy(mid).addScaledVector(SUN, TOWN ? 650 : 1300); F.target.position.copy(mid); F.target.updateMatrixWorld(); F.updateMatrixWorld()
  sun.position.copy(SUN).multiplyScalar(100); 
  // slow shadows of clouds over the hills; never close by, the visible sun says otherwise
  const wp = positionWorld.xz.add(time.mul(vec2(9, 4))), cloud = () => { const c = texture(noise, wp.mul(1 / 1400)).level(0).r.mul(.72).add(texture(noise, wp.mul(1 / 370)).level(0).g.mul(.28)); return varying(mix(1, smoothstep(.40, .50, c).mul(.5).add(.5), smoothstep(90, 260, length(positionWorld.sub(cameraPosition))))) }
  const box4 = uniform(new THREE.Vector4()), rightU = uniform(right), upU = uniform(up), last = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3() }, inside = step(abs(dot(positionWorld, rightU).sub(box4.x)), box4.z).mul(step(abs(dot(positionWorld, upU).sub(box4.y)), box4.w))
  if (TOWN) sun.shadow.shadowNode = mix(float(.86), mix(shadow(F, F.shadow), shadow(N, N.shadow), inside), smoothstep(.02, .30, DAY)).mul(cloud()); else      // near him the sharp map alone: the far one is some seconds old and the sun has moved
  if (WINTER) sun.shadow.shadowNode = mix(float(.62), float(1), min(shadow(N, N.shadow), shadow(F, F.shadow))) /* the light comes from a whole bright horizon: a lamp post drew a ruled line over the road, with no sun */; else sun.shadow.shadowNode = noise ? min(shadow(N, N.shadow), shadow(F, F.shadow)).mul(cloud()) : min(shadow(N, N.shadow), shadow(F, F.shadow))

  return {
    sun, N, F, right, up, dir: SUN, HW, HH,
    /** keep the small map on the rider and the road ahead: 100 m wide, 29 m deep as the sun sees it, snapped to its own texels so edges don't crawl */
    follow(p) {
      if (TOWN) { right.crossVectors(q.set(0, 1, 0), SUN).normalize(); up.crossVectors(SUN, right); sun.position.copy(SUN).multiplyScalar(100) }
      const t = texel, a = Math.round(p.dot(right) / t) * t, b = Math.round(p.dot(up) / t) * t, c = p.dot(SUN)
      q.set(0, 0, 0).addScaledVector(right, a).addScaledVector(up, b).addScaledVector(SUN, c)
      N.target.position.copy(q); N.position.copy(q).addScaledVector(SUN, 75); N.target.updateMatrixWorld(); N.updateMatrixWorld()
      if (TOWN) { box4.value.set(a, b, HW - 1.5, HH - .8); if (DAY.value > .02 && (Math.hypot(p.x - last.p.x, p.z - last.p.z) > 40 || last.d.dot(SUN) < .9997)) { last.p.copy(p); last.d.copy(SUN); const u = 420 / far, v = 300 / F.shadow.mapSize.y; q.set(0, 0, 0).addScaledVector(right, Math.round(a / u) * u).addScaledVector(up, Math.round(b / v) * v).addScaledVector(SUN, c); F.target.position.copy(q); F.position.copy(q).addScaledVector(SUN, 650); F.target.updateMatrixWorld(); F.updateMatrixWorld(); F.shadow.needsUpdate = true } }
    },
    rebake() { F.shadow.needsUpdate = true }
  }
}

/** three.js compares every object with its last picture as soon as a material has a node, still ones too. With `static` set they are skipped; everything that changes for them (time, camera, sun) belongs to the picture, not to the object. Not in the town: there the place of the camera is part of every object's own numbers (highPrecision) */
const observe = THREE.NodeMaterial.prototype.setupObserver; THREE.NodeMaterial.prototype.setupObserver = function (b) { const o = observe.call(this, b); if (b.object?.static && !TOWN) o.hasNode = false; return o }
