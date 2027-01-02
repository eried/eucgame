// The tracks of this player, kept in this browser: the drawn ones and those that somebody sent. Each is kept as the text that it came with (mytrack.js).
import { STORE } from './settings.js'
import { read, stamp, tidy, write } from './mytrack.js'
const KEY = STORE + '-tracks', MOST = 40, PALS = 8, box = () => { try { return globalThis.localStorage || null } catch { return null } }
const raw = () => { try { const o = JSON.parse(box()?.getItem(KEY) || '{}'); return { now: o.now, by: o.by || '', list: Array.isArray(o.list) ? o.list : [], pals: o.pals || {} } } catch { return { by: '', list: [], pals: {} } } }, save = o => { try { box()?.setItem(KEY, JSON.stringify(o)) } catch { /* private window */ } }
/** all of them, the newest first */
export const mine = () => raw().list.flatMap(q => { try { return [{ ...read(q.text), id: q.id }] } catch { return [] } })
/** keeps a track, a new one or a changed one, and says its id. The same one twice is one */
export function keepTrack(o, id = o.id) { const q = raw(), text = write(tidy(o), !!o.lock), same = !id && q.list.find(l => l.text === text); if (same) return same.id; const i = q.list.findIndex(l => l.id === id), e = { id: id || Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text }; if (i >= 0) q.list[i] = e; else q.list.unshift(e); q.list.length = Math.min(q.list.length, MOST); save(q); return e.id }
export function dropTrack(id) { const q = raw(); q.list = q.list.filter(l => l.id !== id); if (q.now === id) delete q.now; save(q) }
/** the one to ride next */
export function choose(id) { const q = raw(); q.now = id; save(q) }
/** the one that is being ridden */
export function current() { if (globalThis.process?.env?.MYTRACK) return tidy(JSON.parse(process.env.MYTRACK)); const q = raw(), e = q.list.find(l => l.id === q.now); if (!e) return null; try { return { ...read(e.text), id: e.id } } catch { return null } }
/** the codes of others for a track, by its stamp */
export const pals = k => { const l = raw().pals[k]; return Array.isArray(l) ? l.filter(c => typeof c === 'string') : [] }
export function addPal(k, code) { const q = raw(); q.pals[k] = [code, ...pals(k).filter(c => c !== code)].slice(0, PALS); save(q) }
/** the maker's name, put on every new track */
export const maker = name => { const q = raw(); if (name !== undefined) { q.by = name; save(q) } return q.by }
