// After a lap: a podium and a list, like on EUC Stats. Laps are kept on this device. With the crew pass (one scan with EUC Planet) the best ones also go to EUC Stats, where everybody's laps are.
import { NIGHTLY } from './settings.js'
const API = import.meta.env?.DEV && new URLSearchParams(location.search).get('api') || 'https://eucstats.ried.no/api/v1/game', SITE = new URL(API).origin, KEEP = 10
/** 252.37 -> 4:12.3 */
export const clock = t => `${Math.floor(t / 60)}:${(Math.floor(t * 10 + 1e-6) / 10 % 60).toFixed(1).padStart(4, '0')}`
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter(k => k || k === 0)); return e }
const button = (cls, text, f) => { const b = el('button', cls, text); b.type = 'button'; b.onclick = f; return b }
const PLACE = ['1ST', '2ND', '3RD'], day = d => new Date(d * 864e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
/** the two helmets: yours, and Gio's motocross one with goggles and the big peak against the sun */
const HELMET = [`<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4b525d" d="M9.5 26C8.5 15 16 8 25 8S40.5 14.5 40.5 23.5C40.5 27 40 31 38.5 35 37.7 37.3 36 38.5 33.5 38.5L29 40H18C13 37.5 10.2 33 9.5 26Z"/><path fill="#0b1118" d="M24.5 17.5H38.8C40 20 40.4 23 39.9 26.5H27C23.2 25 22.3 20.5 24.5 17.5Z"/><path fill="#fff" opacity=".28" d="M27 19H35L31.5 24.8H28C25.5 23.5 25.3 20.8 27 19Z"/><path fill="#26c6da" d="M10.2 29.5C15 32.5 26 33.8 39.4 32L38.7 34.6C27 36.3 16.5 35 11.2 32.6Z"/></svg>`,
  `<svg viewBox="4 2 46 46" aria-hidden="true"><path fill="#1c62d2" d="M6.5 24C6 14.5 12.5 7.5 21.5 7.5 28 7.5 32.5 10.5 34.5 15.5V28L41 32.5C43 34.5 42.5 39 40 41.5L34 42.5C29.5 40.5 26.5 37 21 36.5L11.5 36C8.5 32.5 6.8 28.5 6.5 24Z"/><path fill="#f5c21a" d="M7 27.5L17.5 27 20.8 36.5 11.5 36C9.3 33.5 7.7 30.5 7 27.5Z"/><path fill="#f08c14" d="M21 27.5L34.5 27.5 41 32.5C43 34.5 42.5 39 40 41.5L36.5 42C33 37 28 33.5 21.8 31.5Z"/><path fill="#0d0f15" d="M6.5 22.5C12 22.5 18 21.7 22 20.5L24.5 16.5H37V27.5L34 30.5H26L22 26.5C17 27.3 12 27.7 7 27.7Z"/><path fill="#38a0ff" d="M26.7 18.5H37V26L33.5 28.6H27.8L25 25.7Z"/><path fill="#fff" opacity=".5" d="M29 18.5H32L29.2 27 27 25.5Z"/><path fill="#0d0f15" d="M23 20L13 11.5 30 15.5 48.5 16.2 47.5 18.5 31 18.3Z"/><path fill="#3a84f5" d="M13 11.5C17.5 5.5 24.5 5 30.5 7.5L48.5 16.2 30 15.8 23 17.7Z"/></svg>`], helmet = gio => HELMET[+!!gio]

export class Board {
  /** box: where it is drawn. mem: get(key) and put(object), what the browser remembers. name: a wheel's id -> its name. track: its number on EUC Stats, rival: { name, wheel } who rides here. mem holds only this track's laps, see scores.js */
  constructor(box, mem, { name, track, rival, phone, chime }) { Object.assign(this, { box, mem, name, track, rival, phone, chime, one: true, wheel: '', place: {}, now: null, far: {}, sent: {} }); document.addEventListener('visibilitychange', () => document.hidden || this.poll()) }   // back from the app: ask at once
  /** a finished lap: { wheel, t, falls, splits, gio: his time } */
  lap(l) {
    const laps = this.mem.get('laps') || {}, gio = this.mem.get('gio') || {}, mine = [...laps[l.wheel] || [], [+l.t.toFixed(2), l.falls, Math.floor(Date.now() / 864e5)]].sort((a, b) => a[0] - b[0]).slice(0, KEEP)
    const o = { laps: { ...laps, [l.wheel]: mine }, gio: { ...gio, [l.wheel]: Math.min(+l.gio.toFixed(2), gio[l.wheel] || 1e9) } }; if (mine[0][0] === +l.t.toFixed(2)) o['split_' + l.wheel] = l.splits; this.mem.put(o); this.now = { ...l, t: +l.t.toFixed(2) }
  }
  /** your place among all riders on this track, once you have the crew pass: '3rd' */
  async places() { const id = this.mem.get('pass')?.id; if (!id) { this.place = {}; return } try { const i = (await this.ask('/board?track=' + this.track)).entries.findIndex(e => e.id === id) + 1; this.place = i ? { [this.track]: i + (i % 100 > 10 && i % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][i % 10] || 'th') } : {} } catch { /* the list shows the times without it */ } }
  /** many: the wheels to choose from, else only this one and all */
  show(wheel, all, many) { this.many = many; this.wheel = wheel; this.one = !all; this.sign = null; this.open = true; this.box.hidden = false; this.draw(true); this.sync() }
  hide() { this.open = false; this.sign = null; this.box.hidden = true; this.box.parentElement.classList.remove('signing'); clearTimeout(this.timer) }

  // ---------------------------------------------------------------- EUC Stats
  async ask(path, body, key) {
    const r = await fetch(API + path, { method: body ? 'POST' : 'GET', headers: { ...body && { 'content-type': 'application/json' }, ...key && { authorization: 'Bearer ' + key } }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(9000), credentials: 'omit' })
    const d = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(Error(r.status), { status: r.status, code: d.code || d.detail?.code }); return d
  }
  /** the lists of this wheel and of all wheels. No answer: the laps on this device are shown */
  async load() { const at = Date.now(); if (this.off > at) return; try { const w = this.wheel, list = k => this.ask(`/board?track=${this.track}${k && '&wheel=' + k}`), one = await list(w); this.far = { [w]: one.entries, '': (await list('')).entries } } catch { this.off = at + 6e4; this.far = {} } }
  /** sends the best lap of every wheel that EUC Stats does not have yet */
  async send() {
    const pass = this.mem.get('pass'), laps = this.mem.get('laps') || {}; if (!pass || NIGHTLY) return
    const todo = Object.keys(laps).filter(w => !(this.sent[w] <= laps[w][0][0])).map(w => ({ wheel: w, time_ms: Math.round(laps[w][0][0] * 1000), falls: laps[w][0][1], splits: (this.mem.get('split_' + w) || []).slice(1).map(t => Math.round(t * 1000)) })); if (!todo.length) return
    try { const a = await this.ask('/laps', { track: this.track, laps: todo }, pass.key); for (const l of todo) if (!a.refused?.[l.wheel]) this.sent[l.wheel] = l.time_ms / 1000 } catch (e) { if (e.status === 401) this.mem.put({ pass: undefined }) }
  }
  async sync() { this.busy = true; if (!(this.off > Date.now())) await this.send(); await this.load(); this.busy = false; if (this.open && !this.sign) this.draw() }
  /** the crew pass: EUC Stats gives a code, the phone with EUC Planet says yes to it */
  async pair() {
    const s = this.sign = {}; this.draw()
    let a; try { a = { ...await this.ask('/pair', {}), until: Date.now() + 14 * 6e4 } } catch (e) { a = { bad: e.status === 429 ? 'Too many tries. Wait a few minutes.' : 'EUC Stats does not answer.' } }
    if (this.sign !== s || !this.open) return; this.sign = a; this.draw(); if (a.token) this.poll()
  }
  async poll() {
    clearTimeout(this.timer); const s = this.sign; if (!s?.token || !this.open || s.asking) return; s.asking = true
    let a, e; try { a = await this.ask('/pair/poll', { token: s.token }) } catch (x) { e = x } s.asking = false; if (this.sign !== s) return
    if (a?.key) { this.sign = null; this.mem.put({ pass: { key: a.key, ...a.rider } }); this.sent = {}; this.chime?.(); return this.sync() }
    if (e && (e.status === 410 || Date.now() > s.until)) { this.sign = { bad: 'That code has expired.' }; return this.draw() }
    this.timer = setTimeout(() => this.poll(), 2000)
  }
  /** from the crew pass back to the laps. false: it was not open */
  back() { if (!this.sign) return false; this.sign = null; clearTimeout(this.timer); this.draw(); this.box.querySelector('.save')?.focus({ preventScroll: true }); return true }
  out() { const p = this.mem.get('pass'); this.mem.put({ pass: undefined }); this.sent = {}; if (p) this.ask('/signout', {}, p.key).catch(() => {}); this.draw() }

  // ---------------------------------------------------------------- the picture
  rows() {
    const w = this.one ? this.wheel : '', far = this.far[w], laps = this.mem.get('laps') || {}, gio = this.mem.get('gio') || {}, pass = this.mem.get('pass'), n = this.now
    const best = w ? laps[w]?.[0] && [w, laps[w][0]] : Object.entries(laps).map(([k, l]) => [k, l[0]]).sort((a, b) => a[1][0] - b[1][0])[0]
    if (far) {
      const l = far.map(e => ({ ...e, t: e.time_ms / 1000, me: e.id === pass?.id })), own = l.find(e => e.me); if (best && (!own || own.t > best[1][0] + .001)) { if (own) l.splice(l.indexOf(own), 1); l.push({ ...own, me: true, name: pass?.name || 'You', t: best[1][0], falls: best[1][1], wheel: best[0], draft: !pass }) }
      return l.sort((a, b) => a.t - b.t).map(e => ({ ...e, now: e.me }))
    }
    const l = w ? (laps[w] || []).map(([t, falls, d]) => ({ me: true, name: 'You', t, falls, note: day(d) })) : Object.entries(laps).map(([k, [[t, falls]]]) => ({ me: true, name: 'You', t, falls, wheel: k })), g = w ? gio[w] : Math.min(...Object.values(gio))
    if (g < 1e9) l.push({ gio: true, name: this.rival.name, t: g, wheel: this.rival.wheel, note: this.name(this.rival.wheel) }); l.sort((a, b) => a.t - b.t); const at = l.findIndex(e => e.me && n && e.t === n.t && (w || e.wheel === n.wheel)); if (at >= 0) l[at].now = true; return l
  }
  face(e) {
    const i = el('i', 'av'); if (e.gio || (e.me && !e.has_avatar)) { i.innerHTML = helmet(e.gio); return i }
    if (e.has_avatar) { const m = el('img'); m.alt = ''; m.src = `${SITE}/api/v1/riders/${encodeURIComponent(e.id)}/avatar`; m.onerror = () => m.remove(); i.append(m) } else i.textContent = (e.name || '?').trim().charAt(0).toUpperCase(); return i
  }
  who(e) { const b = el('b', '', e.name || 'Rider'); if (/^[a-z]{2}$/i.test(e.flag || '')) { const f = el('img', 'flag'); f.alt = e.flag; f.onerror = () => f.remove(); f.src = `https://flagcdn.com/24x18/${e.flag.toLowerCase()}.png`; b.prepend(f) } return b }
  draw(first) {
    this.box.parentElement.classList.toggle('signing', !!this.sign); if (this.sign) { this.box.replaceChildren(...this.step()); return this.box.firstChild.focus({ preventScroll: true }) }
    const rows = this.rows(), sub = e => !this.one && e.wheel ? this.name(e.wheel) : e.note || (e.falls ? e.falls + (e.falls > 1 ? ' falls' : ' fall') : e.falls === 0 ? 'No falls' : ''), tag = e => (e?.now ? ' now' : '') + (e?.draft ? ' draft' : ''), far = !!this.far[this.one ? this.wheel : '']
    const chip = (on, text, f) => { const b = button(on ? 'on' : '', text, f); b.setAttribute('aria-pressed', on); return b }, at = this.box.querySelector('.chips')?.scrollLeft || 0, chips = this.many && el('div', 'chips', chip(!this.one, 'All wheels', () => { this.one = false; this.draw(true) }), ...this.many.map(w => chip(this.one && this.wheel === w, this.name(w), () => { this.one = true; this.wheel = w; this.draw(true); if (!this.far[w]) this.load().then(() => this.open && !this.sign && this.wheel === w && this.draw()) })))
    const tabs = el('div', 'tabs', ...chips ? [chips] : [[true, this.name(this.wheel)], [false, 'All wheels']].map(([one, text]) => chip(this.one === one, text, () => { this.one = one; this.draw(true) })), el('small', '', far ? 'All riders' : 'This device'))
    const pod = el('ol', 'podium' + (first ? ' rise' : ''), ...PLACE.map((p, i) => { const e = rows[i]; return e ? el('li', `p${i + 1}${tag(e)}`, el('small', '', p), this.face(e), this.who(e), el('strong', '', clock(e.t)), el('span', '', sub(e))) : el('li', `p${i + 1} free`, el('small', '', p), el('i', 'av', '?'), el('b', '', 'Free')) }))
    const list = rows.length > 3 && el('ol', 'blist' + (first ? ' rise' : ''), ...rows.slice(3).map((e, i) => { const r = el('li', tag(e).trim(), el('small', '', i + 4), this.face(e), this.who(e), el('span', '', sub(e)), el('strong', '', clock(e.t))); r.style.setProperty('--i', Math.min(i, 8)); return r }))
    this.box.replaceChildren(tabs, pod, ...[list, this.foot(far)].filter(Boolean)); if (chips) chips.scrollLeft = at; if (list) { const end = () => list.classList.toggle('more', list.scrollHeight - list.scrollTop > list.clientHeight + 6); list.onscroll = end; end() } const me = list && list.querySelector('.now'); if (me) list.scrollTop = me.offsetTop - list.clientHeight / 2 + me.offsetHeight / 2
  }
  /** below the list: the crew pass */
  foot(far) {
    const p = this.mem.get('pass'), best = (this.mem.get('laps') || {})[this.wheel]?.[0], ok = !best || this.sent[this.wheel] <= best[0]; if (NIGHTLY) return el('p', 'pass', 'Test version: your laps stay on this device'); if (!far) return null
    return p ? el('p', 'pass', el('span', '', ok ? 'Submitted as ' : this.busy ? 'Submitting as ' : 'Not submitted for ', el('b', '', p.name || 'Rider')), !ok && !this.busy && button('link', 'Try again', () => this.sync()), button('link', 'Sign out', () => this.out())) : el('div', 'pass', button('save', 'Submit score with Crew Pass', () => this.pair()))
  }
  /** the crew pass on its own in the middle, like on EUC Stats: the code to scan is also the link to the app */
  step() {
    const s = this.sign, h = el('h3', '', 'Crew Pass'), stop = button('link', 'Cancel', () => this.back()); h.tabIndex = -1; if (s.bad) return [h, el('p', '', s.bad), button('save', 'Try again', () => this.pair()), stop]
    const to = this.phone && s.code && `eucplanet://pair?code=${s.code}&host=${SITE}`, link = (cls, kid) => { const a = el(to ? 'a' : 'div', cls, kid); if (to) a.href = to; return a }   // the address is not encoded: older versions of the app do not decode it
    const app = el('a', '', 'EUC Planet'); app.href = 'https://eucplanet.ried.no'; app.target = '_blank'; app.rel = 'noopener'
    return [h, link('qr', s.qr_rows ? this.qr(s.qr_rows) : el('i', 'spin')), el('strong', 'code', s.code || '······'), this.phone && link('save', 'Open EUC Planet'), el('p', '', app, ' 0.22.0 or newer. In the app: Settings, Backups & leaderboards, Crew pass.'), stop].filter(Boolean)
  }
  qr(rows) { const n = rows.length, c = el('canvas'), g = c.getContext('2d'); c.width = c.height = n * 6; g.fillStyle = '#07090d'; rows.forEach((r, y) => [...r].forEach((v, x) => v === '1' && g.fillRect(x * 6, y * 6, 6, 6))); c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Code to scan with EUC Planet'); return c }
}
