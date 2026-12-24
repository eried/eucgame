// What Gio says. The lines are in public/assets/voice/gio.json. A line with a "file" plays that recording; the others are read by a man's voice of the device itself, if it has one we know, and are only shown if not. Nothing is sent anywhere
const NAMES = /\b(Aaron|Evan|Nathan|Alex|Tom|Reed|Rocko|Eddy|Guy|Davis|David|Mark|Daniel|Fred|Ralph|Arthur|Gordon|Oliver|Rishi|George|James|Ryan)\b|#male/
export class Voice {
  constructor(sound, el, url = 'assets/voice/gio.json') { this.sound = sound; this.el = el; this.lines = {}; this.clips = {}; this.last = {}; this.free = 0; this.t = 0; fetch(url).then(r => r.json()).then(l => { this.lines = l; this.url = url }).catch(() => {}) }
  /** call from a tap: phones only let a page speak after one */
  wake() {
    const s = globalThis.speechSynthesis; if (s && !this.woke) { this.woke = true; try { s.speak(new SpeechSynthesisUtterance('')) } catch { /* no voice here */ } }
    if (this.url && this.sound.c) for (const k in this.lines) for (const l of this.lines[k]) if (l.file && !this.clips[l.file]) { this.clips[l.file] = true; fetch(new URL(l.file, new URL(this.url, location.href))).then(r => r.arrayBuffer()).then(b => this.sound.c.decodeAudioData(b)).then(b => { this.clips[l.file] = b }).catch(() => {}) }
  }
  /** key: what happened. far: metres between you, pan: -1 left .. 1 right. Speaks at most every 7 s, unless it must */
  say(key, { far = 0, pan = 0, must = false, mute = false } = {}) {
    const list = this.lines[key]; if (!list || (!must && (this.t < this.free || this.t < (this.last[key] ?? -99) + 24))) return false
    const i = this.n = ((this.n ?? Math.random() * 9 | 0) + 1) % 997, l = list[i % list.length], loud = Math.min(1, Math.max(.12, 1.15 - far / 38)); this.last[key] = this.t; this.free = this.t + 7; this.until = this.t + 1.2 + l.text.length * .065; this.el.lastElementChild.textContent = l.text; this.el.className = 'on'
    if (mute) return true; const b = this.clips[l.file]; if (b?.duration) { this.sound.clip(b, loud, pan); return true }
    const s = globalThis.speechSynthesis; if (!s) return true
    if (!this.who) { const v = s.getVoices().filter(v => v.localService && /^en/i.test(v.lang)); this.who = v.find(v => NAMES.test(v.name)) }
    if (this.who) { s.cancel(); const u = new SpeechSynthesisUtterance(l.text); u.voice = this.who; u.lang = this.who.lang; u.rate = 1.12; u.pitch = 1; u.volume = loud; s.speak(u) } return true
  }
  step(dt) { this.t += dt; if (this.until && this.t > this.until) { this.until = 0; this.el.className = '' } }
  hush() { this.until = 0; this.el.className = ''; try { globalThis.speechSynthesis?.cancel() } catch { /* fine */ } }
}
