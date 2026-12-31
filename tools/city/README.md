# City from map data

`q.txt`: what to ask OpenStreetMap (Overpass API) for. Save the answer as `data/tromso.json`.
Heights: Kartverket WCS `hoyde-dtm-nhm-25833` (ground) and `hoyde-dom-nhm-25833` (with roofs), GeoTIFF, 2 m, as `data/dtm.tif` and `data/dom.tif`, box 652100,7730100,655500,7733300 (EPSG:25833).
`node bake.mjs` makes `data/city.json` and `data/ground.f32`. `node route.mjs` tests deliveries, `node races.mjs` measures races. `view/` draws it.

Data: © OpenStreetMap contributors (ODbL), © Kartverket (CC BY 4.0). Both must be named in the game when a city goes live.

`bake-town.mjs` makes the whole town for the game: `public/assets/town/tromso.bin` (streets.js reads it, townwork.js builds it, town.js shows it). It wants the map in four parts, `big/osm/1..4.json`, and the heights in 16 pieces of 2050 by 2400 m, `big/dtm/i_j.tif` and `big/dom/i_j.tif`, i and j from 0 to 3, the corner at 648600, 7728600.

`bake-far.mjs` makes the country round the town: `public/assets/town/far.bin` (farland.js draws it). Heights: the same Kartverket ground at 50 m, box 630800,7708700,676800,7754700, as `far/far.tif`.
