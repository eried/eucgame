// What Gio says: the lines and their recordings are in public/assets/voice (gio.json). A line without a recording is only shown
// He speaks seldom: twice a race about the same thing at most, no line twice in a race, and a line comes back only when all the others of its kind were heard
const MOST = 2, ALL = 7, REST = 40, SOON = 25 // times a race for one thing, lines before the finish, seconds of silence after a line, and the same when it must be said
export class Voice {
  constructor(sound, el, url = 'assets/voice/gio.json', mem = { get: () => 0, put() {} }) { this.mem = mem; this.race(); this.sound = sound; this.el = el; this.lines = {}; this.clips = {}; this.t = 0; fetch(url).then(r => r.json()).then(l => { this.lines = l; this.url = url }).catch(() => {}) }
  /** call from a tap, once there is sound: fetches the recordings */
  wake() {
    if (this.url && this.sound.c) for (const k in this.lines) for (const l of this.lines[k]) if (l.file && !this.clips[l.file]) { this.clips[l.file] = true; fetch(new URL(l.file, new URL(this.url, location.href))).then(r => r.arrayBuffer()).then(b => this.sound.c.decodeAudioData(b)).then(b => { this.clips[l.file] = b }).catch(() => {}) }
  }
  /** a new race: he may say everything again, but begins with what you have not heard yet */
  race() { this.count = {}; this.said = new Set(); this.free = -99 }
  /** key: what happened. far: metres between you, pan: -1 left .. 1 right. end: the race is over, this one always comes */
  say(key, { far = 0, pan = 0, must = false, end = false, mute = false, now = {} } = {}) {
    const all = this.lines[key], kind = key.slice(0, 4); if (!all || (!end && (this.t < this.free + (must ? SOON : REST) || (this.count[kind] || 0) >= MOST || this.said.size >= ALL))) return false
    const id = l => l.file || l.text, heard = this.mem.get() || {}, left = all.filter(l => !this.said.has(id(l)) && (!l.when || now[l.when])) /* when: only fits then */, old = Math.min(...left.map(l => heard[id(l)] || 0)), pick = left.filter(l => (heard[id(l)] || 0) === old); if (!pick.length) return false
    const l = pick[Math.random() * pick.length | 0], loud = Math.min(1, Math.max(.12, 1.15 - far / 38)); this.said.add(id(l)); this.mem.put({ ...heard, [id(l)]: Math.max(0, ...Object.values(heard)) + 1 }); this.count[kind] = (this.count[kind] || 0) + 1; this.free = this.t; this.until = this.t + 1.2 + l.text.length * .065; this.el.lastElementChild.textContent = l.text; this.el.className = 'on'
    const b = this.clips[l.file]; if (b?.duration) { this.until = this.t + b.duration + .5; if (!mute) { this.quiet(); this.now = this.sound.clip(b, loud * 2.2, pan) } } return true
  }
  step(dt) { this.t += dt; if (this.until && this.t > this.until) { this.until = 0; this.el.className = '' } }
  /** his words leave the screen, he may finish the sentence */
  still() { this.until = 0; this.el.className = '' }
  quiet() { try { this.now?.stop() } catch { /* it is over */ } this.now = null }
  hush() { this.until = 0; this.el.className = ''; this.quiet() }
}
