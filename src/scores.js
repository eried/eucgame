// What this browser remembers of each track: laps, splits, wins, and the rival's best. Every track has its own, so a lap here never counts there.
// Saved as tracks: { <track number>: { laps: { wheel: [[time, falls, day], ..] }, gio: { wheel: the rival's best }, split: { wheel: [..] }, best: { wheel: time }, wins: { wheel: n }, last } }
const KEEP = 10, MINE = ['laps', 'gio', 'best', 'wins', 'last'], join = (a = [], b = []) => [...new Map([...a, ...b].map(l => [l.join(), l])).values()].sort((x, y) => x[0] - y[0]).slice(0, KEEP)
const each = (a = {}, b = {}, f) => { const o = { ...a }; for (const k in b) o[k] = k in o ? f(o[k], b[k]) : b[k]; return o }

/** o: all that is saved. Until December 2026 there was one road and its laps lay loose: they move to their track. Laps of an older shape of that road go. Returns null if there is nothing to move */
export function tidy(o, main) {
  const loose = Object.keys(o).filter(k => /^(split_|laps$|gio$)/.test(k)), st = o.st || {}; if (!loose.length && !['best', 'last', 'wins'].some(k => k in st) && o.track === undefined) return null
  const n = { ...o, st: { ...st } }, id = o.track, t = o.tracks?.[main] || {}; for (const k of loose) delete n[k]; for (const k of ['best', 'last', 'wins']) delete n.st[k]; delete n.track
  if (id !== main) return n                                                               // wins only made him ride harder: they start again with the new road
  const split = {}, mine = each(t.laps, o.laps, join); for (const k of loose) if (k.startsWith('split_')) split[k.slice(6)] = o[k]
  const best = each(t.best, st.best, Math.min), fresh = Object.keys(split).filter(w => !(t.best?.[w] < (st.best?.[w] ?? 1e9)))
  n.tracks = { ...o.tracks, [main]: { ...t, laps: mine, gio: each(t.gio, o.gio, Math.min), best, wins: each(t.wins, st.wins, Math.max), last: st.last ?? t.last, split: { ...t.split, ...Object.fromEntries(fresh.map(w => [w, split[w]])) } } }; return n
}
/** the memory of one track, read and written like the browser's own: get(key), put(object). Keys that do not belong to a track pass through */
export function onTrack(id, get, put) {
  const all = () => get('tracks') || {}, t = () => all()[id] || {}
  return { get: k => k.startsWith('split_') ? t().split?.[k.slice(6)] : MINE.includes(k) ? t()[k] : get(k),
    put(o) { const mine = { ...t() }, rest = {}; let own = false; for (const k in o) if (k.startsWith('split_')) { mine.split = { ...mine.split, [k.slice(6)]: o[k] }; own = true } else if (MINE.includes(k)) { mine[k] = o[k]; own = true } else rest[k] = o[k]; put(own ? { ...rest, tracks: { ...all(), [id]: mine } } : rest) } }
}
/** your best on every track you have ridden: [{ track, wheel, t, falls }], for a list of all scores. wheel: only that one */
export const bests = (get, wheel) => Object.entries(get('tracks') || {}).flatMap(([track, { laps = {} }]) => { const l = Object.entries(laps).filter(([w, q]) => q[0] && (!wheel || w === wheel)).sort((a, b) => a[1][0][0] - b[1][0][0])[0]; return l ? [{ track: +track, wheel: l[0], t: l[1][0][0], falls: l[1][0][1] }] : [] })
