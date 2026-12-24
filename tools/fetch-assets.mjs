// Downloads the CC0 source files from polyhaven.com into .cache (git-ignored).
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const ROOT = 'https://dl.polyhaven.org/file/ph-assets'
const get = (url, to) => {
  if (fs.existsSync(to)) return
  fs.mkdirSync(path.dirname(to), { recursive: true })
  execFileSync('curl', ['-sfL', '--retry', '4', '-o', to + '.part', url], { stdio: 'inherit' })
  fs.renameSync(to + '.part', to)
  console.log(to, (fs.statSync(to).size / 1e6).toFixed(1) + ' MB')
}

export const MODELS = ['fir_tree_01', 'island_tree_02', 'tree_small_02', 'shrub_02', 'searsia_lucida', 'wild_rooibos_bush',
  'boulder_01', 'namaqualand_boulder_02', 'namaqualand_boulder_05']
export const TEXTURES = ['asphalt_02', 'asphalt_04', 'gravel_floor_02', 'withered_grass', 'forrest_ground_01', 'rock_face_03', 'gravelly_sand', 'denim_fabric', 'fabric_leather_01', 'rough_linen']
export const SKY = 'evening_road_01_puresky'

if (import.meta.url === 'file://' + process.argv[1]) {
  get(`${ROOT}/HDRIs/hdr/1k/${SKY}_1k.hdr`, `.cache/sky/${SKY}_1k.hdr`)
  get(`${ROOT}/HDRIs/extra/Tonemapped%20JPG/${SKY}.jpg`, `.cache/sky/${SKY}.jpg`)
  for (const t of TEXTURES) for (const m of ['diff', 'nor_gl']) {
    try { get(`${ROOT}/Textures/jpg/2k/${t}/${t}_${m}_2k.jpg`, `.cache/tex/${t}_${m}.jpg`) } catch { console.log('missing', t, m) }
  }
  for (const m of MODELS) {
    const dir = `.cache/models/${m}`
    get(`${ROOT}/Models/gltf/1k/${m}/${m}_1k.gltf`, `${dir}/${m}.gltf`)
    const g = JSON.parse(fs.readFileSync(`${dir}/${m}.gltf`))
    for (const b of g.buffers) {
      try { get(`${ROOT}/Models/gltf/1k/${m}/${b.uri}`, `${dir}/${b.uri}`) } catch { get(`${ROOT}/Models/gltf/8k/${m}/${b.uri}`, `${dir}/${b.uri}`) }
    }
    for (const i of g.images) get(`${ROOT}/Models/jpg/1k/${m}/${path.basename(i.uri)}`, `${dir}/${i.uri}`)
  }
}
