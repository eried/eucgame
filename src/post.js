// Picture: motion blur from depth, sun rays, bloom, film curve.
import * as THREE from 'three/webgpu'
import { Fn, If, sin, cos, pass, rtt, uniform, uniformArray, uv, vec2, vec3, vec4, float, mix, smoothstep, saturate, length, dot, clamp, max, min, step, screenCoordinate, interleavedGradientNoise, getViewPosition, Loop, int, renderOutput, luminance, time, fract, rand, select, texture, convertToTexture } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { ao } from 'three/addons/tsl/display/GTAONode.js'
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js'
import { SUN } from './sky.js'

const MOVERS = 5
export class Post {
  constructor(renderer, scene, camera, { samples = 4, taps = 11, rays = true, gloom = true } = {}) {
    this.camera = camera; this.pipe = new THREE.RenderPipeline(renderer); this.pipe.outputColorTransform = false
    const P = this.pass = pass(scene, camera, { samples }), col = P.getTextureNode('output'), dep = P.getTextureNode('depth')
    const pInv = uniform(camera.projectionMatrixInverse), cw = uniform(camera.matrixWorld), prev = this.prev = uniform(new THREE.Matrix4()), shutter = this.shutter = uniform(1), aspect = this.aspect = uniform(1.7)
    // things that move with their own speed: capsule foot (xyz, radius), top offset by height, and velocity * frame time
    this.mp = Array.from({ length: MOVERS }, () => new THREE.Vector4(0, -999, 0, 1)); this.mv = Array.from({ length: MOVERS }, () => new THREE.Vector4()); this.mg = Array.from({ length: MOVERS }, () => new THREE.Vector4()); const mp = uniformArray(this.mp, 'vec4'), mv = uniformArray(this.mv, 'vec4'), mg = uniformArray(this.mg, 'vec4')
    this.sun = uniform(new THREE.Vector3()); this.fade = uniform(1); this.hurt = uniform(0); this.expo = uniform(.95); this.dof = uniform(0); this.dofN = uniform(28, 'int'); this.eye = uniform(new THREE.Vector2(.5, .42)); this.rush = uniform(0); this.split = uniform(0); this.cap = uniform(.055); this.speed = 0; this.focus = uniform(new THREE.Vector2(.55, 2.6)) // sharp up to x metres, fully soft from y

    // rgb + how much this pixel belongs to the player (kept sharp), velocity in the second picture
    const vel = Fn(() => {
      const q = uv(), d = dep.sample(q).r, w = cw.mul(vec4(getViewPosition(q, d, pInv), 1)).xyz.toVar(), was = w.toVar(), own = float(0).toVar()
      Loop(MOVERS, ({ i }) => { const m = mp.element(i), v = mv.element(i), h = clamp(w.y.sub(m.y), 0, v.w), k = step(length(vec3(w.x.sub(m.x), w.y.sub(m.y).sub(h), w.z.sub(m.z))), m.w).mul(step(m.y.add(mg.element(i).x.mul(w.x.sub(m.x))).add(mg.element(i).y.mul(w.z.sub(m.z))).add(mg.element(i).z), w.y));  // above the slope under it, so the road stays blurred
        was.assign(mix(was, w.sub(v.xyz), k)); own.assign(max(own, k)) })
      const c = prev.mul(vec4(was, 1)), pu = c.xy.div(c.w).mul(vec2(.5, -.5)).add(.5), sky = step(.999999, d), off = length(q.sub(this.eye).mul(vec2(aspect, 1))), out = smoothstep(.12, .75, off)
      const v = q.sub(pu).mul(shutter).add(q.sub(this.eye).mul(this.rush).mul(out).mul(float(1).sub(max(own, sky)))), l = length(v.mul(vec2(aspect, 1)))   // faster: the edges stream, the next bend stays sharp
      return vec4(v.mul(min(float(1), this.cap.mul(mix(mix(float(1), float(.3), smoothstep(.055, .065, this.cap)), float(1), out)).div(max(l, 1e-5)))), own, sky)
    })()
    const V = rtt(vel)
    let lit = col
    if (gloom) { const g = this.ao = ao(dep, null, camera); g.resolutionScale = .5; g.radius.value = .55; g.thickness.value = 1; g.scale.value = 1.15; g.samples.value = 8; const a = g.getTextureNode(); this.aoTex = a; lit = rtt(Fn(() => { const q = uv(), t = vec2(1).div(vec2(a.size(0))), s = [[0, 0], [1.2, .4], [-.4, 1.2], [-1.2, -.4], [.4, -1.2]].reduce((n, [x, y]) => n.add(a.sample(q.add(t.mul(vec2(x, y)))).r), float(0)).mul(.2); return vec4(col.sample(q).rgb.mul(mix(float(1), s, .85)), 1) })()) }
    const blur = Fn(() => {
      const q = uv(), v = V.sample(q), j = interleavedGradientNoise(screenCoordinate).sub(.5), s = lit.sample(q).rgb.toVar(), n = float(1).toVar()
      Loop(taps, ({ i }) => { const t = float(i).add(.5).add(j).div(taps).sub(.5), p = q.add(v.xy.mul(t)), o = V.sample(p), k = float(1).sub(max(o.z, 0).mul(float(1).sub(v.z))); s.addAssign(lit.sample(p).rgb.min(vec3(24)).mul(k)); n.addAssign(k) })
      If(this.dof.greaterThan(.001), () => { // soft background behind the phone: only far points spread
        const far = p => smoothstep(this.focus.x, this.focus.y, getViewPosition(p, dep.sample(p).r, pInv).z.negate()), here = far(q).toVar(), c = s.div(n).toVar(), m = float(1).toVar(), a0 = j.mul(6.283)
        If(here.greaterThan(.01), () => { Loop({ start: int(0), end: this.dofN, type: 'int', condition: '<' }, ({ i }) => { const f = float(i).add(.5).div(float(this.dofN)), a = float(i).mul(2.39996).add(a0), p = q.add(vec2(cos(a), sin(a).mul(aspect)).mul(f.sqrt().mul(here).mul(this.dof).mul(.011))), w = far(p); c.addAssign(lit.sample(p).rgb.min(vec3(16)).mul(w)); m.addAssign(w) }) })
        s.assign(c.div(m)); n.assign(1)
      })
      return vec4(s.div(n), 1)
    })()
    const B = rtt(blur), glow = this.bloom = bloom(B, .17, .72, 1.25)
    // at speed the lens pulls red and blue apart, only near the edges
    const fringe = Fn(() => { const q = uv(), e = q.sub(this.eye), k = this.split.mul(smoothstep(.10, .60, dot(e, e))), c = B.sample(q).rgb.toVar(); If(this.split.greaterThan(1e-4), () => { c.r.assign(B.sample(q.sub(e.mul(k))).r); c.b.assign(B.sample(q.add(e.mul(k))).b) }); return c })()
    let out = fringe.add(glow.rgb).add(glow.rgb.mul(vec3(.34, .09, .02))) // the red fringe film gets around bright light
    if (rays) {
      const R = rtt(Fn(() => { // light streaming past hills and trees
        const q = uv(), to = this.sun.xy.sub(q), j = interleavedGradientNoise(screenCoordinate), s = float(0).toVar()
        Loop(22, ({ i }) => { const p = q.add(to.mul(float(i).add(j).div(22).mul(.92))), far = length(p.sub(this.sun.xy).mul(vec2(aspect, 1))); s.addAssign(V.sample(p).w.mul(smoothstep(.55, 0, far)).mul(float(1).sub(float(i).div(30)))) })
        return vec4(s.div(22).mul(this.sun.z), 0, 0, 1)
      })(), null, null, { resolutionScale: .25 })
      const t = vec2(1).div(vec2(R.size(0))), r = [[.6, .3], [-.3, .6], [-.6, -.3], [.3, -.6], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].reduce((a, [x, y]) => a.add(R.sample(uv().add(t.mul(vec2(x, y)))).r), float(0)).div(8)
      // lit air adds up with distance: thin in front of the rider, full on the hills
      const px = vec2(1).div(vec2(dep.size(0))), air = [[.8, .3], [-.3, .8], [-.8, -.3], [.3, -.8]].reduce((a, [x, y]) => { const p = uv().add(px.mul(vec2(x, y))); return a.add(float(1).sub(getViewPosition(p, dep.sample(p).r, pInv).z.mul(1 / 22).exp())) }, float(0)).mul(.25)
      out = out.add(vec3(1, .70, .40).mul(r).mul(air).mul(.20))
    }
    const film = Fn(() => {
      const q = uv().sub(.5), vg = dot(q.mul(vec2(1.05, 1.2)), q.mul(vec2(1.05, 1.2))), lens = float(1).sub(vg.mul(.42)), c = renderOutput(vec4(out.mul(this.expo).mul(lens.mul(lens)), 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb.toVar(), l = luminance(c)   // the lens darkens the corners before the film sees them, so the sun stays white
      c.assign(max(mix(vec3(l), c, 1.34), 0).pow(vec3(1.12)))
      c.assign(mix(c, c.mul(c).mul(float(3).sub(c.mul(2))), .45))                                                             // a little more contrast
      c.addAssign(mix(vec3(-.004, .004, .018), vec3(.016, .004, -.016), smoothstep(.1, .75, l)))                              // cool shadows, warm lights
      c.assign(mix(c, vec3(l).mul(vec3(1.0, .82, .78)), this.hurt.mul(.45)))
      c.addAssign(rand(screenCoordinate.div(1.5).floor().div(977).add(fract(time))).sub(.5).mul(smoothstep(0, .22, l).mul(float(1).sub(smoothstep(.45, .95, l))).mul(.034).add(.006)));   // grain lives in the middle tones
      return vec4(c.mul(this.fade), 1)
    })()
    this.pipe.outputNode = film; this.first = true; this.now = new THREE.Matrix4(); this.v3 = new THREE.Vector3()
  }
  /** movers: [{x,y,z,r,h,vx,vy,vz}], first one is the player */
  render(dt, movers) {
    const c = this.camera; c.updateMatrixWorld(); this.now.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); if (this.first) { this.prev.value.copy(this.now); this.first = false }
    this.shutter.value = Math.min(4, THREE.MathUtils.lerp(1 / 72, 1 / 45, this.speed) / Math.max(dt, 1e-3)) ; this.aspect.value = c.aspect
    for (let i = 0; i < MOVERS; i++) { const m = movers[i]; if (m) { this.mp[i].set(m.x, m.y, m.z, m.r); this.mv[i].set(m.vx * dt, m.vy * dt, m.vz * dt, m.h); this.mg[i].set(m.gx, m.gz, m.r > 2 ? .10 : .045, 0) } else this.mp[i].y = -999 }
    const v = this.v3.copy(SUN).multiplyScalar(5000).add(c.position).project(c), ahead = c.getWorldDirection(new THREE.Vector3()).dot(SUN); this.sun.value.set(v.x * .5 + .5, .5 - v.y * .5, THREE.MathUtils.smoothstep(ahead, .35, .8))
    this.dofN.value = this.dof.value > .5 ? 28 : 10 // the ride only needs a few pixels of softness
    this.pipe.render(); this.prev.value.copy(this.now)
  }
  cut() { this.first = true }
}
