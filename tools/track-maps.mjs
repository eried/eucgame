// The shape and the facts of every track for the loading screen. Run it after a road changes: node tools/track-maps.mjs  -> src/trackmaps.json
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url'
if (process.argv[2] === 'one') {
  globalThis.self ??= globalThis; const R = await import('../src/road.js'), { BENDS } = await import('../src/roadside.js'), n = 150, X = [], Z = []; let up = 0, path = 0
  for (let i = 0; i < n; i++) { const f = R.frame(i * R.N / n); X.push(f.x); Z.push(f.z) } for (let s = 0; s < R.N; s += 10) { up += Math.max(0, R.frame((s + 10) % R.N).y - R.frame(s).y); path += R.PATH[s] > .5 ? 10 : 0 }
  const x0 = Math.min(...X), z0 = Math.min(...Z), w = Math.max(...X) - x0, h = Math.max(...Z) - z0, k = 1000 / Math.max(w, h), p = X.map((x, i) => [Math.round((x - x0) * k), Math.round((Z[i] - z0) * k), R.PATH[Math.floor(i * R.N / n)] > .5 ? 1 : 0])
  console.log(JSON.stringify({ w: Math.round(w * k), h: Math.round(h * k), at: [Math.round(x0 + w / 2), Math.round(z0 + h / 2), Math.round(Math.max(w, h))], km: +(R.N / 1000).toFixed(1), corners: BENDS.length, up: Math.round(up), path: +(path / R.N).toFixed(2), wide: +(R.HALF * 2).toFixed(1), p }))
} else {
  const { TRACKS } = await import('../src/tracks.js'), out = {}; for (const t of TRACKS) if (t.id) out[t.id] = JSON.parse(execFileSync(process.execPath, [fileURLToPath(import.meta.url), 'one'], { env: { ...process.env, TRACK: t.id }, encoding: 'utf8' }).trim().split('\n').pop())
  fs.writeFileSync(new URL('../src/trackmaps.json', import.meta.url), '{\n' + Object.entries(out).map(([k, v]) => `"${k}": ${JSON.stringify(v)}`).join(',\n') + '\n}\n'); for (const k in out) { const { p, ...r } = out[k]; console.log(k, JSON.stringify(r)) }
}
