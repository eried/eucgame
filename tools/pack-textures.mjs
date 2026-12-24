// Resizes the CC0 textures and the sky for the game: .cache -> public/assets
import fs from 'node:fs'
import sharp from 'sharp'
import { SKY } from './fetch-assets.mjs'
fs.mkdirSync('public/assets/tex', { recursive: true })
const J = { asphalt_04: [2048, 'road'], asphalt_02: [2048, 'crack'], gravel_floor_02: [1024, 'gravel'], withered_grass: [1024, 'straw'], forrest_ground_01: [1024, 'floor'], rock_face_03: [2048, 'rock'], gravelly_sand: [1024, 'sand'], denim_fabric: [512, 'denim'], fabric_leather_01: [512, 'leather'], rough_linen: [512, 'linen'] }
await Promise.all(Object.entries(J).flatMap(([t, [size, name]]) => [['diff', 'd', 80], ['nor_gl', 'n', 84]].map(([m, k, quality]) =>
  sharp(`.cache/tex/${t}_${m}.jpg`).resize(size).jpeg({ quality }).toFile(`public/assets/tex/${name}_${k}.jpg`))))
// upper half of the sky plus a sliver below the horizon
await sharp(`.cache/sky/${SKY}.jpg`, { limitInputPixels: false }).resize(8192, 4096).extract({ left: 0, top: 0, width: 8192, height: 2176 }).jpeg({ quality: 84 }).toFile('public/assets/sky.jpg')
fs.copyFileSync(`.cache/sky/${SKY}_1k.hdr`, 'public/assets/sky_1k.hdr')
