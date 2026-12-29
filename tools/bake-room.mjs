// The living room of the career's first scene: a photographed room, all the way round, made small for the game. node tools/bake-room.mjs anniversary_lounge_4k.hdr
// The photo is "Anniversary Lounge" by Poly Haven (polyhaven.com/a/anniversary_lounge), CC0. A picture file knows no light brighter than white, so light c is kept as (c / (c + 1)) ^ (1 / 2.2); src/room.js turns it back.
import fs from 'node:fs'
import sharp from 'sharp'
const b = fs.readFileSync(process.argv[2]), OUT = process.argv[3] || 'public/assets/', EXP = +(process.env.EXP || 1); let i = 0
const line = () => { let s = ''; while (b[i] !== 10) s += String.fromCharCode(b[i++]); i++; return s }; let l; while ((l = line()) !== ''); const [, h, , w] = line().split(' ').map(Number), px = Buffer.alloc(w * h * 4)
for (let y = 0; y < h; y++) { if (b[i] !== 2 || b[i + 1] !== 2) throw Error('old kind of file'); i += 4; for (let c = 0; c < 4; c++) for (let x = 0; x < w;) { let n = b[i++]; if (n > 128) { const v = b[i++]; for (n -= 128; n--; x++) px[(y * w + x) * 4 + c] = v } else for (; n--; x++) px[(y * w + x) * 4 + c] = b[i++] } }
const out = Buffer.alloc(w * h * 3); let sum = 0; for (let k = 0; k < w * h; k++) { const e = px[k * 4 + 3], f = e ? 2 ** (e - 136) * EXP : 0; for (let c = 0; c < 3; c++) { const v = px[k * 4 + c] * f; sum += Math.min(v, 4); out[k * 3 + c] = Math.round(255 * (v / (v + 1)) ** (1 / 2.2)) } }
console.log(w, h, 'middle light', (sum / w / h / 3).toFixed(3))
const p = sharp(out, { raw: { width: w, height: h, channels: 3 }, limitInputPixels: false }); await p.clone().webp({ quality: 82 }).toFile(OUT + 'room.webp'); await p.clone().resize(2048).webp({ quality: 78 }).toFile(OUT + 'low/room.webp')
for (const f of ['room.webp', 'low/room.webp']) console.log(f, fs.statSync(OUT + f).size >> 10, 'KB')
