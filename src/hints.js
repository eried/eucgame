// What EUC Planet says while you ride: the way, if you want it, and a report when you tap Voice. Its words are the app's own; the voice is the one your phone reads aloud with, as in the app
const TURN = a => (Math.abs(a) > 1.95 ? 'Sharp ' : Math.abs(a) < .75 ? 'Bear ' : 'Turn ') + (a < 0 ? 'left' : 'right')

/** how long a hint stays, and how long it is quiet before the same one comes again, seconds. moved, wrong: metres ridden before the first hint, and the wrong way before he hears about it */
const STAY = 4.5, QUIET = { straight: 40, wrong: 16 }, MOVED = 12, WRONG = 14

/** turns the way into hints, each one for a moment and then away again. step gives what to show, or null, and now and then what to say */
export class Guide {
  constructor() { this.reset() }
  reset() { this.turn = null; this.stage = 0; this.back = this.moved = this.none = this.up = 0; this.wait = 0; this.last = ''; this.there = false; this.show = null }
  pop(id, show, stay = STAY) { this.show = show; this.last = id; this.up = stay }
  /** turn: { d, a } or null, straight on. left: metres to the goal, near: how close is there, v: m/s, far(m): a distance in words */
  step(dt, { turn, left, near = 5, v, far }) {
    let say = null; const out = () => ({ show: this.show, say }), go = v * dt; this.moved += go; this.wait -= dt; if (this.show && (this.up -= dt) <= 0) this.show = null
    if (left < near) { if (!this.there) { this.there = true; this.pop('there', { a: null, text: 'You have arrived' }); say = 'You have arrived at your destination' } return out() } if (left > near + 12) this.there = false; if (this.there) return out()
    if (turn && !turn.d && Math.abs(turn.a) > 3) { // he has to ride that way for a while: at the start, or while he turns round, it is no news
      this.back += go; this.turn = null; this.stage = this.none = 0; if (this.last !== 'wrong') this.show = null; if (this.back > WRONG && v > 1 && (this.last !== 'wrong' || this.wait <= 0)) { this.pop('wrong', { a: Math.PI, text: 'Wrong way', bad: true }); this.wait = QUIET.wrong; say = 'Wrong way. Make a U-turn' } return out() }
    if (this.back) { this.back = 0; if (this.last === 'wrong') { this.show = null; this.last = '' } } if (this.moved < MOVED) return out()
    const ahead = d => { this.none += dt; if (this.none > 1.2 && this.last !== 'straight' || this.none > 1.2 && this.wait <= 0) { const first = this.last !== 'straight'; this.pop('straight', { a: null, text: 'Continue straight', d }, first ? STAY : 3); this.wait = QUIET.straight; if (first) say = 'Continue straight' } return out() }
    if (!turn) { this.turn = null; this.stage = 0; return ahead() }
    const was = this.turn; if (!was || Math.sign(was.a) !== Math.sign(turn.a) || turn.d > was.d + 25) this.stage = 0; this.turn = { ...turn }
    const now = Math.max(12, v * 1.5), soon = Math.max(60, v * 7), t = TURN(turn.a); if (turn.d > soon) return ahead(turn.d); this.none = 0
    if (turn.d <= now) { if (this.stage < 2) { this.stage = 2; this.pop('turn', { a: turn.a, text: t + ' now' }); say = t + ' now' } }
    else if (!this.stage) { this.stage = 1; this.pop('turn', { a: turn.a, text: t, d: turn.d }); if (turn.d > now * 1.5) say = `In ${far(turn.d)}, ${t.toLowerCase()}` } else if (this.show && this.last === 'turn') this.show.d = turn.d
    return out()
  }
}
/** a distance the way it is said. m: metres, mph: yards and miles */
export function spoken(m, mph) { const s = mph ? m * 1.0936 : m, big = mph ? m / 1609.344 : m / 1000; if (s >= 950) { const n = big.toFixed(1).replace(/\.0$/, ''); return `${n} ${mph ? 'mile' : 'kilometer'}${n === '1' ? '' : 's'}` } const k = s > 200 ? 50 : 10; return `${Math.max(10, Math.round(s / k) * k)} ${mph ? 'yards' : 'meters'}` }

/** the voice of the phone itself */
export class Speaker {
  constructor(may, before) { this.may = may; this.before = before; this.s = globalThis.speechSynthesis; this.s?.getVoices() }
  get there() { return !!this.s }
  get busy() { return !!this.s?.speaking }
  /** inside a tap, once: iPhones stay silent otherwise */
  wake() { if (!this.s || this.awake) return; this.awake = true; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; this.s.speak(u) }
  say(t) {
    if (!this.s || !this.may()) return false; const l = this.s.getVoices().filter(v => /^en/i.test(v.lang)), v = l.find(v => v.localService && /en[-_](US|GB)/i.test(v.lang)) || l[0], u = this.last = new SpeechSynthesisUtterance(t)
    u.lang = v?.lang || 'en-US'; if (v) u.voice = v; u.rate = 1.05; if (this.s.speaking || this.s.pending) this.s.cancel(); this.before?.(1 + t.length * .07); this.s.speak(u); return true
  }
  hush() { if (this.busy) this.s.cancel() }
}
