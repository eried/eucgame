// The laps on a track of one's own. There is no list on EUC Stats for it: every lap has a code instead that holds the time, the wheel and the falls. Somebody else with the same track types it in and sees it next to theirs.
import { Board, clock } from './board.js'
import { code, decode, stamp } from './mytrack.js'
import { addPal, pals } from './mytracks.js'
import { ICON } from './icons.js'
import { card, give } from './trackdraw.js'
const el = (t, c, ...k) => { const e = document.createElement(t); if (c) e.className = c; e.append(...k); return e }, svg = (n, s = 22) => { const q = el('i'); q.innerHTML = `<svg viewBox="0 0 24 24" width="${s}" height="${s}" aria-hidden="true"><path fill="currentColor" d="${ICON[n]}"/></svg>`; return q.firstChild }
export class OwnLaps extends Board {
  /** more: { track: the track, wheels: all ids in their order, units() } */
  constructor(box, mem, o, more) { super(box, mem, { rival: {}, ...o }); this.own = more.track; this.more = more; this.key = stamp(this.own) }
  lap(l) { super.lap({ ...l, gio: 1e6 }) }
  async places() {} async sync() {} async poll() {}
  show() { this.open = true; this.box.hidden = false; this.draw() }
  hide() { this.open = false; this.box.hidden = true }
  rows() {
    const all = Object.entries(this.mem.get('laps') || {}).flatMap(([wheel, l]) => l.map(([t, falls]) => ({ wheel, t, falls, me: true }))).map(e => ({ ...e, code: code(this.key, { ms: Math.round(e.t * 1000), falls: e.falls, wheel: e.wheel }, this.more.wheels) })), n = this.now, own = all.sort((a, b) => a.t - b.t); for (const e of own) if (n && e.t === n.t && e.wheel === n.wheel) { e.now = true; break }
    const keep = own.filter((e, i) => i < 5 || e.now), L = [...keep, ...pals(this.key).flatMap(c => { const d = decode(this.key, c, this.more.wheels); return d ? [{ t: d.ms / 1000, falls: d.falls, wheel: d.wheel, code: c }] : [] })]; return L.sort((a, b) => a.t - b.t)
  }
  draw() {
    const rows = this.rows(), sub = e => `${this.name(e.wheel)}, ${e.falls ? e.falls + (e.falls > 1 ? ' falls' : ' fall') : 'no falls'}`, best = rows.find(e => e.now) || rows.find(e => e.me), list = el('ol', 'codes', ...rows.map((e, i) => el('li', e.now ? 'now' : '', el('small', '', i + 1), el('b', '', e.me ? 'You' : 'Friend'), el('strong', '', clock(e.t)), el('span', '', sub(e)), el('code', '', e.code))))
    const f = el('form', 'try'), put = el('input'), ok = el('button', '', svg('check')), send = best && el('button', 'send', svg('share'), 'Share my time'); Object.assign(put, { placeholder: "A friend's code", maxLength: 20, autocomplete: 'off', autocapitalize: 'characters', spellcheck: false }); put.setAttribute('aria-label', "A friend's code"); ok.setAttribute('aria-label', 'Compare'); f.append(put, ok); put.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); f.requestSubmit() } }
    f.onsubmit = e => { e.preventDefault(); const d = decode(this.key, put.value, this.more.wheels); f.classList.remove('no'); if (!d) { void f.offsetWidth; f.classList.add('no'); put.setAttribute('aria-invalid', true); put.select(); return } addPal(this.key, code(this.key, d, this.more.wheels)); this.chime?.(); this.draw() }
    if (send) { send.type = 'button'; send.onclick = async () => { send.disabled = true; const o = this.own, b = await card(o, { units: this.more.units(), lap: { time: clock(best.t), code: best.code, falls: best.falls, wheel: this.name(best.wheel) } }); const s = await give({ blob: b, file: 'euc-' + (o.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'track') + '.jpg', title: o.name, text: `${o.name}: ${clock(best.t)}, ${best.code}` }); send.disabled = false; if (s) send.lastChild.textContent = s } }
    this.box.replaceChildren(...rows.length ? [list] : [el('p', 'none', 'No lap yet')], f, ...send ? [send] : [])
  }
}
