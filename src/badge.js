// Ilya's badge: our own mark of two open rings and a dot, in the spirit of the round blue ones he wears.
import { vec2, vec3, dot, length, fwidth, smoothstep, step, abs, mix, saturate } from 'three/tsl'
/** p: a vec2 with the middle at 0, r: the radius. Gives { on: how much of the badge is here, tint } */
export function badge(p, r) {
  const q = p.div(r), d = length(q), w = fwidth(d).max(.004), ring = (a, b) => smoothstep(w.negate(), w, d.sub(a)).mul(smoothstep(w, w.negate(), d.sub(b)))
  const cut = (x, y, k) => smoothstep(w.negate(), w, abs(dot(q, vec2(y, -x))).sub(k)).max(step(dot(q, vec2(x, y)), 0))   /* a slanted gap on the side (x, y) */
  const outer = ring(.68, 1).mul(cut(.80, .60, .085)), inner = ring(.38, .50).mul(cut(-.80, -.60, .085)), dot9 = smoothstep(w, w.negate(), d.sub(.14))
  return { on: saturate(outer.add(inner).add(dot9)), tint: mix(vec3(.010, .165, .52), vec3(.055, .47, .80), saturate(q.x.add(q.y).mul(.35).add(.5))) }
}
