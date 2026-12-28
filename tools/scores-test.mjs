// node tools/scores-test.mjs   the memory of the tracks: moving the old laps, and that tracks never mix
import assert from 'node:assert/strict'; import { tidy, onTrack, bests } from '../src/scores.js'
const old = { track: 2, wheel: 'v14', pass: { key: 'x' }, laps: { v14: [[250, 0, 1], [260, 2, 1]] }, gio: { v14: 249 }, split_v14: [0, 5, 9], st: { rides: 4, best: { v14: 250 }, last: 260, wins: { v14: 2 }, odo: 9 } }
const n = tidy(old, 2), t = n.tracks[2]; assert.deepEqual(t.laps, old.laps); assert.deepEqual(t.split, { v14: [0, 5, 9] }); assert.equal(t.best.v14, 250); assert.equal(t.wins.v14, 2); assert.equal(t.last, 260); assert.deepEqual(n.st, { rides: 4, odo: 9 }); assert.equal(n.laps, undefined); assert.equal(n.split_v14, undefined); assert.equal(n.pass.key, 'x'); assert.equal(n.wheel, 'v14')
assert.equal(tidy(n, 2), null); assert.equal(tidy({}, 2), null); assert.equal(tidy({ st: { rides: 1 } }, 2), null)
const older = tidy({ ...old, track: 1 }, 2); assert.equal(older.tracks, undefined); assert.equal(older.st.best, undefined); assert.equal(older.st.rides, 4)
// a tab with the old version saved a lap after the move
const both = tidy({ ...n, track: 2, laps: { v14: [[240, 0, 2]], p6: [[200, 1, 2]] }, split_v14: [0, 4, 8], st: { rides: 5, best: { v14: 240 } } }, 2).tracks[2]; assert.deepEqual(both.laps.v14.map(l => l[0]), [240, 250, 260]); assert.equal(both.laps.p6.length, 1); assert.deepEqual(both.split.v14, [0, 4, 8]); assert.equal(both.best.v14, 240)
const slow = tidy({ ...n, track: 2, laps: { v14: [[270, 0, 2]] }, split_v14: [0, 7, 14], st: { best: { v14: 270 } } }, 2).tracks[2]; assert.deepEqual(slow.split.v14, [0, 5, 9]); assert.equal(slow.best.v14, 250)
let mem = structuredClone(n); const get = k => mem[k], put = o => { mem = { ...mem, ...o } }, a = onTrack(2, get, put), b = onTrack(3, get, put)
assert.equal(b.get('laps'), undefined); b.put({ laps: { p6: [[90, 0, 3]] }, gio: { p6: 88 }, split_p6: [0, 3] }); assert.deepEqual(a.get('laps'), old.laps); assert.deepEqual(b.get('split_p6'), [0, 3]); assert.equal(a.get('split_p6'), undefined); b.put({ pass: { key: 'y' } }); assert.equal(a.get('pass').key, 'y'); assert.equal(mem.tracks[3].pass, undefined)
assert.deepEqual(bests(get), [{ track: 2, wheel: 'v14', t: 250, falls: 0 }, { track: 3, wheel: 'p6', t: 90, falls: 0 }]); assert.deepEqual(bests(get, 'p6').map(l => l.track), [3])
console.log('all ok')
