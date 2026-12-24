// Half-size textures for the low tier (phones): public/assets/{tex,plants,sky.jpg} -> public/assets/low, as WebP
import fs from 'node:fs'
import sharp from 'sharp'
const A = 'public/assets/', out = A + 'low/'; let was = 0, now = 0
const one = async f => { const m = await sharp(A + f).metadata(), to = out + f.replace(/\.\w+$/, '.webp'), normal = /_b?n\./.test(f); await sharp(A + f).resize(Math.round(m.width / 2)).webp({ quality: normal ? 84 : 78, alphaQuality: 90 }).toFile(to); was += fs.statSync(A + f).size; now += fs.statSync(to).size }
for (const d of ['tex', 'plants']) fs.mkdirSync(out + d, { recursive: true })
const list = ['sky.jpg', ...['tex', 'plants'].flatMap(d => fs.readdirSync(A + d).filter(f => /\.(jpg|webp)$/.test(f) && !/linen/.test(f)).map(f => d + '/' + f))]
for (let i = 0; i < list.length; i += 6) await Promise.all(list.slice(i, i + 6).map(one))
console.log(`${list.length} files, ${(was / 1e6).toFixed(1)} MB -> ${(now / 1e6).toFixed(1)} MB`)
