// Every way to crash, reached by inputs alone. Used by "npm test" and, on screen, by ?tour (all crashes, then a full lap).
import * as R from './road.js'
const straight = R.TOWN ? 0 : (() => { let best = 0, at = 0, n = 0; for (let s = 0; s < R.N * 2; s++) { if (Math.abs(R.frame(s).curv) < .004 && !R.sandy(s % R.N)) { if (++n > best) { best = n; at = s - n + 1 } } else n = 0 } return at % R.N })()
const railed = R.TOWN ? 0 : R.RAIL[1].findIndex((v, i) => v && R.RAIL[1][(i + 40) % R.N])
/** right side of the road at s, how steep the ground rises between the shoulder and 12 m out */
const rise = s => { const f = R.frame(s % R.N), h = l => R.height(f.x - f.tz * l, f.z + f.tx * l); let m = -9; for (let l = 5; l < 12; l += .7) m = Math.max(m, (h(l + .7) - h(l)) / .7); return m }
const stretch = ok => { if (R.TOWN) return 0; for (let s = 0; s < R.N; s += 5) { let n = 0; while (n < 45 && !R.railAt((s + n) % R.N, 6) && Math.abs(R.frame(s + n).curv) < .012 && ok(rise(s + n))) n += 3; if (n >= 45) return s } return 0 }
const open = stretch(g => g < .35), cut = stretch(g => g > .95)

const tight = R.TOWN ? 0 : (() => { let m = 0, at = 0; for (let s = 0; s < R.N; s++) { const c = Math.abs(R.frame(s).curv); if (c > m) { m = c; at = s } } return (at - 70 + R.N) % R.N })()

/** too fast for the tightest bend, m/s */
const QUICK = R.TOWN ? 17 : Math.min(24, Math.max(17, Math.sqrt(9.81 * 1.6 / Math.abs(R.frame(tight + 70).curv))))

/** name: wheel, start (m), side (m), speed (m/s), input(ride, time, what a careful rider would do) */
export const CASES = {
  cutout: { wheel: 'v14', s: straight, v: 8, f: (r, t, p) => ({ steer: p.steer, punch: 1, brake: 0 }) },
  wobble: { wheel: 'v14', s: straight, v: 19, f: (r, t, p) => ({ steer: p.steer * .8, punch: r.load < .84 ? p.punch : 0, brake: 0 }) },
  scrape: { wheel: 'v14', s: tight, v: QUICK, f: (r, t, p) => ({ steer: p.steer, punch: r.v < QUICK ? .3 : 0, brake: 0 }) },
  washout: { wheel: 'v14', s: open, v: 9, f: r => ({ punch: r.v < 9 ? .4 : 0, brake: 0, steer: r.lat < 6 && !r.turned ? .35 : (r.turned = 1), ...r.turned && Math.abs(r.roll) > .5 ? { punch: 0, brake: 1 } : {} }) },
  sand: { wheel: 'v14', s: (R.SAND[0]?.s ?? 200) - 60, v: 16, f: (r, t, p) => ({ ...p, punch: r.dig > .3 ? 0 : p.punch, brake: r.dig > .3 ? 1 : 0 }) },
  bank: { wheel: 'v14', s: cut, v: 9, f: r => ({ punch: r.v < 9 ? .4 : 0, brake: 0, steer: .75 }) },
  rail: { wheel: 'v14', s: railed, v: 12, f: (r, t) => ({ punch: .3, brake: 0, steer: t < .5 ? .8 : 0 }) },
  bend: { wheel: 'v14', s: tight, v: 20, why: 'scrape', f: (r, t, p) => ({ steer: p.steer, punch: .5, brake: 0 }) },
  car: { wheel: 'v14', s: 60, v: 8, lat: -R.LANE, cars: true, f: (r, t, p) => ({ ...p }) }
}
if (R.CITY) delete CASES.washout      // beside that road lies a pavement, and it holds

/** ?tour: plays the list on screen, one after the other, then a lap. Result in window.tourResult */
export class Tour {
  constructor(g, what) { this.g = g; this.list = what === 'lap' ? ['lap'] : [...Object.keys(CASES), 'tree', ...(what === 'crashes' ? [] : ['lap'])]; this.out = []; this.i = -1; this.next() }
  next() {
    const { g } = this; this.name = this.list[++this.i]; this.t = 0; this.end = 0; this.fr = [0, 0]
    if (!this.name) { g.S.script = null; g.S.solo = g.S.auto = false; window.tourResult = this.out; console.log('TOUR ' + JSON.stringify(this.out)); g.report('Tour\n' + this.out.map(o => `${o.ok ? 'ok  ' : 'FAIL'} ${o.name.padEnd(8)} ${o.info}`).join('\n')); return }
    if (this.name === 'lap') { g.S.script = null; g.S.solo = false; g.setWheel(g.want); g.start(); g.S.auto = true; return }
    const c = this.name === 'tree' ? this.tree() : CASES[this.name]; g.S.auto = false; g.setWheel(c.wheel); g.S.solo = !c.cars; g.start(c.s, c.lat ?? R.LANE, c.v, c.heading); g.S.script = c.f; g.S.lane = c.lat ?? R.LANE
  }
  /** a tree near the road that nothing blocks */
  tree() { for (let s = 0; s < R.N; s += 3) for (const sd of [1, -1]) { const f = R.frame(s), lat = sd * 6.5, x = f.x - f.tz * lat, z = f.z + f.tx * lat; if (R.railAt(s, lat)) continue; for (const q of this.g.solids(x, z)) { const d = Math.hypot(q.x - x, q.z - z); const flat = [.25, .5, .75, 1].every(k => Math.abs(R.height(x + (q.x - x) * k, z + (q.z - z) * k) - R.height(x, z)) < .09 * d * k + .05); if (q.kind === 'tree' && d > 5 && d < 22 && flat) { const h = Math.atan2(q.x - x, -(q.z - z)); return { wheel: 'v14', s, v: 9, lat, heading: h, f: r => { const e = Math.atan2(q.x - r.x, -(q.z - r.z)) - r.heading; return { punch: r.v < 9 ? .6 : 0, brake: 0, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(e), Math.cos(e)) * 3)) } } } } } } return CASES.rail }
  step(raw) {
    if (!this.name) return; const { S, me } = this.g; this.t += raw; this.fr[0]++; this.fr[1] += raw
    if (this.name === 'lap') { if (S.mode === 'done') this.log(true, `${S.meT.toFixed(1)} s, ${S.crashes} falls`); else if (S.mode === 'crash' && !this.end) { this.end = 1; this.log(false, 'crashed: ' + S.why) } return }
    if (S.mode === 'crash') { this.end += raw; if (this.end > 5) this.log(S.why === this.name || (this.name === 'tree' && S.why === 'rock'), `${S.why} at ${Math.round(me.ride.crash.v * 2.237)} mph, load ${Math.round(me.ride.crash.load * 100)}%`) } else if (this.t > 45) this.log(false, 'no crash')
  }
  log(ok, info) { this.out.push({ name: this.name, ok, info: info + `, ${(this.fr[0] / this.fr[1]).toFixed(0)} fps` }); this.next() }
}
