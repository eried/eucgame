// Pictures of a drawn track: small in the lists, large on the card that is sent to others.
import { RIVALS } from './rivals.js'
import { PLACES9, SKIES, placeOf, walk } from './mytrack.js'
/** whose photo stands for a place: the track that plays there */
export const HOME = { desert: 2, forest: 10, circuit: 9, city: 6, suburbs: 11 }, TINT = { desert: ['#3a2c17', '#e6b667'], forest: ['#16301f', '#7fd68a'], circuit: ['#1d2a38', '#8fb9ea'], city: ['#272a33', '#c3c9da'], suburbs: ['#26323e', '#cfe2f2'] }
const HOST = { desert: 'gio', forest: 'xan', circuit: 'landy', city: 'wrongway', suburbs: 'ilya' }
export const host = o => HOST[o.place]
/** the place with its own rider in it if he rides along, else empty */
export const photo = o => `assets/tracks/rider-${HOME[o.place]}${o.rival && o.rival === HOST[o.place] ? '' : 'x'}.jpg`
export const metres = (m, units) => units === 'mph' ? (m / 1609.344).toFixed(1) + ' mi' : (m / 1000).toFixed(1) + ' km'
export const about = (o, units) => [metres(walk(o.line).all, units), PLACES9[o.place], SKIES[o.sky]].join(', ')
const cache = new Map()
/** the way round as points in a box, from the start on */
export function shape(o, x, y, w, h) { const k = JSON.stringify(o.line); let c = cache.get(k); if (!c) { const P = walk(o.line, 10).P, X = P.map(p => p[0]), Z = P.map(p => p[1]); cache.set(k, c = { P, a: Math.min(...X), b: Math.max(...X), c: Math.min(...Z), d: Math.max(...Z) }); if (cache.size > 80) cache.delete(cache.keys().next().value) } const s = Math.min(w / (c.b - c.a || 1), h / (c.d - c.c || 1)); return c.P.map(p => [x + w / 2 + (p[0] - (c.a + c.b) / 2) * s, y + h / 2 + (p[1] - (c.c + c.d) / 2) * s]) }
/** draws it: a line with a dot at the start */
export function trace(g, o, x, y, w, h, { ink = TINT[o.place][1], wide = 3, dot = wide * 1.25 } = {}) { const P = shape(o, x + wide, y + wide, w - wide * 2, h - wide * 2); g.save(); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = ink; g.lineWidth = wide; g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(...P[0], dot, 0, 7); g.fill(); g.restore() }
const load = u => new Promise(f => { const i = new Image(); i.onload = () => f(i); i.onerror = () => f(null); i.src = u })
/** the card: the place, the way round, its name, and with a lap the time and the code that proves it. A jpg */
export async function card(o, { units, lap, url } = {}) {
  const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d'), p = await load(photo(o)); await Promise.all(['400 90px Russo', '500 40px Roboto', '700 40px Roboto'].map(f => document.fonts.load(f))).catch(() => {})
  g.fillStyle = TINT[o.place][0]; g.fillRect(0, 0, W, H); if (p) { const k = Math.max(W / p.naturalWidth, H / p.naturalHeight); g.filter = 'blur(3px) saturate(.9)'; g.drawImage(p, (W - p.naturalWidth * k) / 2, (H - p.naturalHeight * k) * .4, p.naturalWidth * k, p.naturalHeight * k); g.filter = 'none' } const f = g.createLinearGradient(0, 0, 0, H); f.addColorStop(0, '#05080dcc'); f.addColorStop(.35, '#05080d8c'); f.addColorStop(1, '#05080df2'); g.fillStyle = f; g.fillRect(0, 0, W, H)
  g.shadowColor = '#000a'; g.shadowBlur = 26; trace(g, o, 130, 110, W - 260, lap ? 600 : 740, { ink: '#26c6da', wide: 17, dot: 21 }); g.shadowBlur = 0
  const say = (s, x, y, font, ink = '#fff', a = 'left') => { g.font = font; g.fillStyle = ink; g.textAlign = a; g.textBaseline = 'alphabetic'; g.fillText(s, x, y) }; let size = 92; do g.font = `400 ${size}px Russo`; while (g.measureText(o.name).width > W - 160 && (size -= 4) > 30)
  let y = lap ? 850 : 1010; say(o.name, 80, y, `400 ${size}px Russo`); y += 62; say(about(o, units), 80, y, '400 38px Roboto', '#ffffffd0')
  if (lap) { y += 150; say(lap.time, 80, y, '400 118px Russo', '#ffd24a'); y += 62; say(`${lap.wheel}, ${lap.falls ? lap.falls + (lap.falls > 1 ? ' falls' : ' fall') : 'no falls'}`, 80, y, '400 38px Roboto', '#ffffffd0'); say(lap.code, 80, H - 90, '700 52px Roboto', '#fff') } else { y += 56; const l = [o.rival && 'Rival: ' + RIVALS[o.rival].name, o.by && 'Made by ' + o.by].filter(Boolean).join(', '); if (l) say(l, 80, y, '400 38px Roboto', '#ffffffd0') }
  say('EUC Game', W - 80, H - 90, '400 42px Russo', '#26c6da', 'right'); return new Promise(f => c.toBlob(f, 'image/jpeg', .9))
}
/** hands a picture or a text to the phone's own sharing, or saves and copies it. Says what happened, or '' */
export async function give({ blob, file, text, url, title }) {
  const d = { title }; if (text) d.text = text; if (url) d.url = url; if (blob) { const f = new File([blob], file, { type: blob.type }); if (navigator.canShare?.({ files: [f] })) d.files = [f] }
  if (matchMedia('(pointer: coarse)').matches && navigator.share && (!blob || d.files)) try { await navigator.share(d); return '' } catch (e) { if (e.name === 'AbortError') return '' }
  if (blob) { const u = URL.createObjectURL(blob), a = Object.assign(document.createElement('a'), { href: u, download: file }); a.click(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return 'Saved' } return copy([text, url].filter(Boolean).join('\n'))
}
export async function copy(s) { try { await navigator.clipboard.writeText(s); return 'Copied' } catch { const t = Object.assign(document.createElement('textarea'), { value: s }); document.body.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok ? 'Copied' : 'Could not copy' } }
