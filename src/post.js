// Picture: motion blur from depth, sun rays, bloom, film curve.
import * as THREE from 'three/webgpu'
import { Fn, pass, rtt, uniform, uniformArray, uv, vec2, vec3, vec4, float, mix, smoothstep, saturate, length, dot, clamp, max, min, step, screenCoordinate, interleavedGradientNoise, getViewPosition, Loop, int, renderOutput, luminance, time, fract, rand, select, texture, convertToTexture } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js'
import { SUN } from './sky.js'

const MOVERS = 5
export class Post {
  constructor(renderer, scene, camera, { samples = 4, taps = 9, rays = true, gloom = true } = {}) {
    this.camera = camera; this.pipe = new THREE.RenderPipeline(renderer); this.pipe.outputColorTransform = false
    const P = this.pass = pass(scene, camera, { samples }), col = P.getTextureNode('output'), dep = P.getTextureNode('depth')
    const pInv = uniform(camera.projectionMatrixInverse), cw = uniform(camera.matrixWorld), prev = this.prev = uniform(new THREE.Matrix4()), shutter = this.shutter = uniform(1), aspect = this.aspect = uniform(1.7)
    // things that move with their own speed: capsule foot (xyz, radius), top offset by height, and velocity * frame time
    this.mp = Array.from({ length: MOVERS }, () => new THREE.Vector4(0, -999, 0, 1)); this.mv = Array.from({ length: MOVERS }, () => new THREE.Vector4()); const mp = uniformArray(this.mp, 'vec4'), mv = uniformArray(this.mv, 'vec4')
    this.sun = uniform(new THREE.Vector3()); this.fade = uniform(1); this.hurt = uniform(0); this.expo = uniform(1.0)

    // rgb + how much this pixel belongs to the player (kept sharp), velocity in the second picture
    const vel = Fn(() => {
      const q = uv(), d = dep.sample(q).r, w = cw.mul(vec4(getViewPosition(q, d, pInv), 1)).xyz.toVar(), was = w.toVar(), own = float(0).toVar()
      Loop(MOVERS, ({ i }) => { const m = mp.element(i), v = mv.element(i), h = clamp(w.y.sub(m.y), 0, v.w), k = step(length(vec3(w.x.sub(m.x), w.y.sub(m.y).sub(h), w.z.sub(m.z))), m.w).mul(step(m.y.add(.035), w.y)); was.assign(mix(was, w.sub(v.xyz), k)); own.assign(max(own, k)) })
      const c = prev.mul(vec4(was, 1)), pu = c.xy.div(c.w).mul(vec2(.5, -.5)).add(.5), v = q.sub(pu).mul(shutter), l = length(v.mul(vec2(aspect, 1)))
      return vec4(v.mul(min(float(1), float(.055).div(max(l, 1e-5)))), own, step(.999999, d))
    })()
    const V = rtt(vel)
    let lit = col
    if (gloom) { const g = this.ao = ao(dep, null, camera); g.resolutionScale = .5; g.radius.value = .55; g.thickness.value = 1; g.scale.value = 1.15; g.samples.value = 8; const a = g.getTextureNode(); this.aoTex = a; lit = rtt(Fn(() => { const q = uv(), t = vec2(1).div(vec2(a.size(0))), s = [[0, 0], [1.2, .4], [-.4, 1.2], [-1.2, -.4], [.4, -1.2]].reduce((n, [x, y]) => n.add(a.sample(q.add(t.mul(vec2(x, y)))).r), float(0)).mul(.2); return vec4(col.sample(q).rgb.mul(mix(float(1), s, .85)), 1) })()) }
    const blur = Fn(() => {
      const q = uv(), v = V.sample(q), j = interleavedGradientNoise(screenCoordinate).sub(.5), s = lit.sample(q).rgb.toVar(), n = float(1).toVar()
      Loop(taps, ({ i }) => { const t = float(i).add(.5).add(j).div(taps).sub(.5), p = q.add(v.xy.mul(t)), o = V.sample(p), k = float(1).sub(max(o.z, 0).mul(float(1).sub(v.z))); s.addAssign(lit.sample(p).rgb.min(vec3(24)).mul(k)); n.addAssign(k) })
      return vec4(s.div(n), 1)
    })()
    const B = rtt(blur), glow = this.bloom = bloom(B, .26, .72, 1.0)
    let out = B.rgb.add(glow.rgb)
    if (rays) {
      const R = rtt(Fn(() => { // light streaming past hills and trees
        const q = uv(), to = this.sun.xy.sub(q), j = interleavedGradientNoise(screenCoordinate), s = float(0).toVar()
        Loop(22, ({ i }) => { const p = q.add(to.mul(float(i).add(j).div(22).mul(.92))), far = length(p.sub(this.sun.xy).mul(vec2(aspect, 1))); s.addAssign(V.sample(p).w.mul(smoothstep(.55, 0, far)).mul(float(1).sub(float(i).div(30)))) })
        return vec4(s.div(22).mul(this.sun.z), 0, 0, 1)
      })(), null, null, { resolutionScale: .25 })
      const t = vec2(1).div(vec2(R.size(0))), r = [[.6, .3], [-.3, .6], [-.6, -.3], [.3, -.6], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].reduce((a, [x, y]) => a.add(R.sample(uv().add(t.mul(vec2(x, y)))).r), float(0)).div(8)
      out = out.add(vec3(1, .70, .40).mul(r).mul(float(1).sub(V.sample(uv()).z.mul(.72))).mul(.34))  // thinner in front of the rider, who is close
    }
    const film = Fn(() => {
      const c = renderOutput(vec4(out.mul(this.expo), 1), THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace).rgb.toVar(), l = luminance(c), q = uv().sub(.5)
      c.assign(mix(vec3(l), c, 1.14))
      c.assign(mix(c, c.mul(c).mul(float(3).sub(c.mul(2))), .30))                                                             // a little more contrast
      c.addAssign(mix(vec3(-.004, .004, .018), vec3(.016, .004, -.016), smoothstep(.1, .75, l)))                              // cool shadows, warm lights
      const vg = dot(q.mul(vec2(1.05, 1.2)), q.mul(vec2(1.05, 1.2))); c.mulAssign(float(1).sub(vg.mul(.62)))
      c.assign(mix(c, vec3(l).mul(vec3(1.0, .82, .78)), this.hurt.mul(.45)))
      c.addAssign(rand(uv().add(fract(time))).sub(.5).mul(.022)); return vec4(c.mul(this.fade), 1)
    })()
    this.pipe.outputNode = film; this.first = true; this.now = new THREE.Matrix4(); this.v3 = new THREE.Vector3()
  }
  /** movers: [{x,y,z,r,h,vx,vy,vz}], first one is the player */
  render(dt, movers) {
    const c = this.camera; c.updateMatrixWorld(); this.now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.first) { this.prev.value.copy(this.now); this.first = false }
    this.shutter.value = Math.min(1.6, .55 * (1 / 60) / Math.max(dt, 1e-3)) ; this.aspect.value = c.aspect
    for (let i = 0; i < MOVERS; i++) { const m = movers[i]; if (m) { this.mp[i].set(m.x, m.y, m.z, m.r); this.mv[i].set(m.vx * dt, m.vy * dt, m.vz * dt, m.h) } else this.mp[i].y = -999 }
    const v = this.v3.copy(SUN).multiplyScalar(5000).add(c.position).project(c), ahead = c.getWorldDirection(new THREE.Vector3()).dot(SUN); this.sun.value.set(v.x * .5 + .5, .5 - v.y * .5, THREE.MathUtils.smoothstep(ahead, .35, .8))
    this.pipe.render(); this.prev.value.copy(this.now)
  }
  cut() { this.first = true }
}
