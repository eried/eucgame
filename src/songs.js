// The music app on the phone at work. The first eleven were made for this game, who plays them is made up; "Danse Nå" is the song of a friend of the game, the others are real recordings that are free to use (docs/credits.md). A song shows up as soon as its file is in public/assets/songs (vite.config.js looks which ones are there, and how long they are)
import { clamp } from './util.js'
const THERE = typeof __SONGS__ === 'undefined' ? {} : __SONGS__
export const SONGS = [
  { id: 'dansena', name: 'Danse Nå', by: 'Lars-K, L. Osarumwense, J. Johnsen', c: ['#ff8a2a', '#c2186b'] },
  { id: 'battery10', name: 'Ten Percent Left', by: 'Low Voltage', c: ['#ff3d8b', '#4a1fb8'] },
  { id: 'pierogi', name: 'Pierogi na wynos', by: 'Babcia Beat', c: ['#ff5b4a', '#b01030'] },
  { id: 'nordlys', name: 'Nordlys', by: 'Mørketid', c: ['#39e6a0', '#10457a'] },
  { id: 'extracheese', name: 'Extra Cheese', by: 'The Delivery Boys', c: ['#ffc53d', '#e0641a'] },
  { id: 'tiltback', name: 'Tiltback', by: 'PWM', c: ['#ff4030', '#2a0a10'] },
  { id: 'sidewalk', name: 'Sidewalk Surfer', by: 'One Wheel Drive', c: ['#35d0ff', '#1b62d8'] },
  { id: 'lastorder', name: 'The Last Order', by: 'Nordlandet Orkester', c: ['#c9a45c', '#1c2230'] },
  { id: 'polarnight', name: 'Polar Night', by: 'Nattskift', c: ['#5a7bd8', '#0b1030'] },
  { id: 'headwind', name: 'Headwind', by: 'Motvind', c: ['#9fc3cc', '#22404a'] },
  { id: 'eightmin', name: 'Eight Minutes Left', by: 'Klokka', c: ['#e0452a', '#1b0d10'] },
  { id: 'homelights', name: 'Home Lights', by: 'Siste Strøm', c: ['#ffb866', '#3a1c3c'] },
  { id: 'kalinka', name: 'Kalinka (1910)', by: 'Albert Janpolski', c: ['#d83a3a', '#40101a'] },
  { id: 'michele', name: 'Tarantella di San Michele', by: 'Orchestra Cantodinizio', c: ['#4fae6a', '#a02a20'] },
  { id: 'williamtell', name: 'William Tell, the gallop', by: 'United States Marine Band', c: ['#e8b23a', '#7a1f2a'] },
  { id: 'mountainking', name: 'Hall of the Mountain King', by: 'Grieg, Musopen Symphony', c: ['#7fb7d8', '#16283c'] },
  { id: 'tarantella', name: 'Tarantella', by: 'United States Air Force Band', c: ['#f0c04a', '#2a5a8a'] },
  { id: 'funiculi', name: 'Funiculì, funiculà (1906)', by: 'Francesco Daddi', c: ['#ff8a3a', '#3a2a5a'] }
].filter(s => THERE[s.id]).map(s => ({ ...s, len: THERE[s.id] }))

/** plays them one after the other, off the disk: a decoded song would take 40 MB. sound: for its output, so that mute and pause count here too */
export class Player {
  constructor(sound) { this.sound = sound; this.i = -1; this.on = false; sound.radio = this }
  get song() { return SONGS[this.i] }
  get at() { return this.el?.currentTime || 0 }
  get left() { return clamp(this.at / (this.song?.len || 1)) }
  /** must run inside a tap the first time */
  play(i = Math.max(0, this.i)) {
    this.ready?.(); const c = this.sound.c, n = SONGS.length; if (!c || !n) return; if (!this.el) { const e = this.el = new Audio(); e.preload = 'none'; this.gain = c.createGain(); this.gain.gain.value = .5; c.createMediaElementSource(e).connect(this.gain).connect(this.sound.out); e.onended = () => { if (this.on) this.play(this.i + 1) }; e.onerror = () => { this.on = false; this.say?.() }; c.addEventListener('statechange', () => { if (this.on) c.state === 'running' ? e.play().catch(() => {}) : e.pause() }) }        // the game stands still: so does the song
    i = (i % n + n) % n; if (i !== this.i) { this.i = i; this.el.src = `assets/songs/${this.song.id}.mp3` } this.on = true; this.sound.still(); this.el.play().catch(() => {}); this.say?.()
  }
  stop() { this.on = false; this.el?.pause(); this.say?.() }
  toggle(i = this.i) { this.on && i === this.i ? this.stop() : this.play(i) }
  /** a short piece of the game's own music comes: make room for it */
  duck(s) { if (!this.on) return; const g = this.gain.gain, t = this.sound.c.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(.1, t, .08); g.setTargetAtTime(.5, t + s, .5) }
}
