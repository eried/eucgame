// What EUC Planet says while you ride: the way, if you want it, and a report when you tap Voice. Its words are the app's own; the voice is the one your phone reads aloud with, as in the app
const TURN = a => (Math.abs(a) > 1.95 ? 'Sharp ' : Math.abs(a) < .75 ? 'Bear ' : 'Turn ') + (a < 0 ? 'left' : 'right')

/** turns the way into hints. step gives what to show, and now and then what to say, each thing once */
export class Guide {
  constructor() { this.reset() }
  reset() { this.turn = null; this.stage = 0; this.bad = 0; this.free = 0; this.none = 0; this.there = false; this.show = null }
  /** turn: { d, a } or null, straight on. left: metres to the goal, near: how close is there, v: m/s, far(m): a distance in words */
  step(dt, { turn, left, near = 5, v, far }) {
    this.free -= dt; let say = null; const wrong = turn && !turn.d && Math.abs(turn.a) > 3
    if (left < near) { this.show = { a: null, text: 'You have arrived' }; if (!this.there) { this.there = true; say = 'You have arrived at your destination' } return { ...this, say } } if (left > near + 12) this.there = false
    this.bad = wrong ? this.bad + dt : 0; if (wrong) { // only when he really rides the wrong way: at a corner the line can point back for a moment
      if (this.bad > 1.2 || !this.show) { this.show = { a: Math.PI, text: 'Wrong way', bad: true }; if (v > 1 && this.free <= 0) { this.free = 12; say = 'Wrong way. Make a U-turn' } this.turn = null; this.stage = 0; this.none = 0 } return { ...this, say } }
    if (!turn) { this.none += dt; if (this.none > .5) { if (!this.show || this.show.a !== null || this.there) say = 'Continue straight'; this.turn = null; this.stage = 0; this.show = { a: null, text: 'Continue straight' } } return { ...this, say } }
    this.none = 0; const was = this.turn; if (!was || Math.sign(was.a) !== Math.sign(turn.a) || turn.d > was.d + 25) this.stage = 0; this.turn = { ...turn }
    const now = Math.max(12, v * 1.5), soon = Math.max(60, v * 7), t = TURN(turn.a)
    if (turn.d <= now) { if (this.stage < 2) { this.stage = 2; say = t + ' now' } this.show = { a: turn.a, text: t + ' now' } }
    else if (turn.d <= soon) { if (!this.stage) { this.stage = 1; if (turn.d > now * 1.5) say = `In ${far(turn.d)}, ${t.toLowerCase()}` } this.show = { a: turn.a, text: t, d: turn.d } }
    else { if (!this.show || this.show.a !== null) say = 'Continue straight'; this.show = { a: null, text: 'Continue straight', d: turn.d } } return { ...this, say }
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
