// What Gio says: the lines and their recordings are in public/assets/voice (gio.json). A line without a recording is only shown
export class Voice {
  constructor(sound, el, url = 'assets/voice/gio.json') { this.sound = sound; this.el = el; this.lines = {}; this.clips = {}; this.last = {}; this.free = 0; this.t = 0; fetch(url).then(r => r.json()).then(l => { this.lines = l; this.url = url }).catch(() => {}) }
  /** call from a tap, once there is sound: fetches the recordings */
  wake() {
    if (this.url && this.sound.c) for (const k in this.lines) for (const l of this.lines[k]) if (l.file && !this.clips[l.file]) { this.clips[l.file] = true; fetch(new URL(l.file, new URL(this.url, location.href))).then(r => r.arrayBuffer()).then(b => this.sound.c.decodeAudioData(b)).then(b => { this.clips[l.file] = b }).catch(() => {}) }
  }
  /** key: what happened. far: metres between you, pan: -1 left .. 1 right. Speaks at most every 7 s, unless it must */
  say(key, { far = 0, pan = 0, must = false, mute = false } = {}) {
    const list = this.lines[key]; if (!list || (!must && (this.t < this.free || this.t < (this.last[key] ?? -99) + 24))) return false
    const i = this.n = ((this.n ?? Math.random() * 9 | 0) + 1) % 997, l = list[i % list.length], loud = Math.min(1, Math.max(.12, 1.15 - far / 38)); this.last[key] = this.t; this.free = this.t + 7; this.until = this.t + 1.2 + l.text.length * .065; this.el.lastElementChild.textContent = l.text; this.el.className = 'on'
    const b = this.clips[l.file]; if (b?.duration) { this.until = this.t + b.duration + .5; if (!mute) { this.quiet(); this.now = this.sound.clip(b, loud * 2.2, pan) } } return true
  }
  step(dt) { this.t += dt; if (this.until && this.t > this.until) { this.until = 0; this.el.className = '' } }
  quiet() { try { this.now?.stop() } catch { /* it is over */ } this.now = null }
  hush() { this.until = 0; this.el.className = ''; this.quiet() }
}
