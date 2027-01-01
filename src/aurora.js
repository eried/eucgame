// The northern lights: curtains of light that hang in the sky and wave. Drawn small and soft into a picture of its own, only while they are there; the sky lays it over the stars.
import * as THREE from 'three/webgpu'
import { Fn, Loop, float, int, vec2, vec3, vec4, uniform, screenUV, screenCoordinate, log2, length, texture, normalize, smoothstep, exp, mix, pow, uv } from 'three/tsl'

export class Aurora {
  /** steps: how many layers of air each ray goes through. part: how much smaller than the screen the picture is */
  constructor(renderer, noise, { steps = 26, part = 4 } = {}) {
    this.r = renderer; this.part = part; this.dot = uniform(new THREE.Vector2(.01, .01)); this.t = uniform(0); this.much = uniform(0); this.wild = uniform(0); this.p = uniform(new THREE.Matrix4()); this.w = uniform(new THREE.Matrix4())
    this.rt = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false }); this.rt.texture.generateMipmaps = false; const m = new THREE.NodeMaterial(); m.depthTest = m.depthWrite = false; m.fog = false; m.toneMapped = false
    /* the curtains follow a line of equal height in the noise: in the picture itself every square has corners of its own, and they stood in the sky as a fine net. So it is drawn once more, twice as large, round and with finer steps of brightness */
    const soft = this.soft = new THREE.RenderTarget(512, 512, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), once = new THREE.NodeMaterial(); once.depthTest = once.depthWrite = false
    once.fragmentNode = Fn(() => { const q = uv().mul(256).sub(.5), i = q.floor().toVar(), a = q.fract().toVar(), b = a.oneMinus().toVar(), w0 = b.mul(b).mul(b).div(6), w3 = a.mul(a).mul(a).div(6).toVar(), w1 = a.mul(a).mul(a.mul(3).sub(6)).add(4).div(6).toVar(), g0 = w0.add(w1).toVar(), g1 = g0.oneMinus().toVar(), h0 = i.sub(.5).add(w1.div(g0)).div(256).toVar(), h1 = i.add(1.5).add(w3.div(g1)).div(256).toVar(), T = (x, y) => texture(noise, vec2(x, y)).level(0)
      return T(h0.x, h0.y).mul(g0.x).add(T(h1.x, h0.y).mul(g1.x)).mul(g0.y).add(T(h0.x, h1.y).mul(g0.x).add(T(h1.x, h1.y).mul(g1.x)).mul(g1.y)) })(); this.first = new THREE.QuadMesh(once)
    const M = (p, f, l = 0) => texture(soft.texture, p.mul(f)).level(l), t = this.t, wild = this.wild
    m.fragmentNode = Fn(() => {
      const q = screenUV, v = this.p.mul(vec4(q.x.mul(2).sub(1), float(1).sub(q.y.mul(2)), .5, 1)), d = normalize(this.w.mul(vec4(v.xyz.div(v.w), 0)).xyz).toVar(), sum = vec3(0).toVar(), up = d.y.max(.01), at = d.xz.div(up.add(.13)).toVar()
      // where it is and where it is not, and slow waves that push the curtains about: the same for all heights, so they stand upright
      const cell = screenCoordinate.floor().mod(3), grain = cell.x.mul(3).add(cell.y).mul(4).mod(9).add(.5).div(9).toVar()      /* nine even parts of the step from one layer to the next, spread over three by three points, which at() takes together again: any other grain stood in the sky as a net or as ribs */
      // near the horizon the layers lie far apart: there everything is drawn wider, or you would count them
      const gap = length(at).mul(1.15 / steps).toVar(), w = gap.mul(.36).add(.015).toVar(), thin = float(-.5).div(w.mul(w)).toVar(), full = float(.027).div(w.add(.012)).toVar(), lod = log2(gap.mul(.42 * 256 * .8).max(1)).toVar()
      const last = float(.5).toVar()
      // turn: where a curtain bends away and is seen along its own cloth it fades, or it would end in a straight cut
      Loop({ start: int(0), end: int(steps), type: 'int', condition: '<' }, ({ i }) => {
        const k = float(i).add(grain).div(steps).toVar(), p = at.mul(k.mul(1.15).add(1)).toVar(), push = M(p.add(vec2(t.mul(.020), t.mul(-.013))), .055, lod.sub(1.6).max(0)).rg.sub(.5), s = p.add(push.mul(wild.mul(2.2).add(3.4))).toVar()
        const f = M(s.add(vec2(t.mul(-.016), t.mul(.010))), .030, lod.sub(1.9).max(0)).b.sub(.5), turn = smoothstep(.12, 3.2, f.sub(last).abs().div(gap)).mul(1.02).add(.015).toVar(), curtain = exp(f.mul(f).mul(thin)).mul(full).mul(turn), veil = exp(f.mul(f).mul(-110)).mul(.07)
        const rays = pow(M(s.add(vec2(t.mul(.05), t.mul(.03))), .42, lod.add(smoothstep(.2, 1.6, lod).mul(1.3)) /* seen at a slant the ray ran along the squares of the picture, and they stood in the sky as ribs */).g.mul(1.45).clamp(0, 1), 2.6).mul(2.1).add(.10), here = smoothstep(.34, .62, M(p.sub(t.mul(.2)), .017).r.add(wild.mul(.10)))
        const h = k, body = smoothstep(0, .05, h).mul(exp(h.mul(-3.3))), color = mix(mix(vec3(.75, .16, .42), vec3(.10, 1.0, .42), smoothstep(.0, .10, h.add(wild.mul(-.035)))), vec3(.42, .13, .86), smoothstep(.22, .85, h))
        last.assign(f); sum.addAssign(color.mul(curtain.mul(rays).add(veil)).mul(body).mul(here))
      })
      return vec4(sum.mul(20.5 / steps).mul(smoothstep(.0, .16, d.y)).mul(this.much), 1)
    })()
    this.quad = new THREE.QuadMesh(m); this.on = false
    /* the same three by three points taken together twice: once was enough only where the light is even, at the foot of a curtain the grain still stood as a net */
    this.calm = new THREE.RenderTarget(16, 16, { type: THREE.HalfFloatType, depthBuffer: false }); this.calm.texture.generateMipmaps = false; const even = new THREE.NodeMaterial(); even.depthTest = even.depthWrite = false; even.fog = false; even.toneMapped = false; even.fragmentNode = Fn(() => vec4(this.nine(this.rt.texture, screenUV), 1))(); this.again = new THREE.QuadMesh(even)
  }
  /** the light at this point of the screen, a little smoothed */
  at(q) { return this.nine(this.calm.texture, q) }
  nine(t, q) { const s = this.dot; return [-1, 0, 1].flatMap(y => [-1, 0, 1].map(x => [x, y])).reduce((c, [x, y]) => c.add(texture(t, q.add(s.mul(vec2(x, y)))).rgb), vec3(0)).div(9) /* three by three whole points, all alike: only then the grain of the rays cancels out, it lay in the sky as a net */ }
  /** much: 0 none .. 1 a night to remember. Returns how bright it is at this moment, for the snow */
  draw(camera, much, dt, w, h) {
    this.t.value += dt * (1 + this.wild.value * 1.6); const t = this.t.value, wave = (f, a) => Math.sin(t * f + a) * .5 + .5, burst = Math.max(0, wave(.071, 1.3) * wave(.113, .2) * 1.9 - .55); this.wild.value = Math.min(1, burst); const now = much * (.62 + .22 * wave(.31, 0) + .75 * this.wild.value); this.much.value = now
    if (much <= 0 && !this.on) return 0; this.on = much > 0
    const W = Math.max(8, Math.round(w / this.part)), H = Math.max(8, Math.round(h / this.part)); if (this.rt.width !== W || this.rt.height !== H) { this.rt.setSize(W, H); this.calm.setSize(W, H) } this.dot.value.set(1 / W, 1 / H)
    this.p.value.copy(camera.projectionMatrixInverse); this.w.value.copy(camera.matrixWorld); const was = this.r.getRenderTarget(); if (this.first) { this.r.setRenderTarget(this.soft); this.first.render(this.r); if ((this.drawn = (this.drawn || 0) + 1) > 90) this.first = null /* its program is made in the background: the first pictures stay empty */ } this.r.setRenderTarget(this.rt); this.quad.render(this.r); this.r.setRenderTarget(this.calm); this.again.render(this.r); this.r.setRenderTarget(was); return now
  }
}
