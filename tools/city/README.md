# City from map data (prototype, not in the game yet)

`q.txt`: what to ask OpenStreetMap (Overpass API) for. Save the answer as `data/tromso.json`.
Heights: Kartverket WCS `hoyde-dtm-nhm-25833` (ground) and `hoyde-dom-nhm-25833` (with roofs), GeoTIFF, 2 m, as `data/dtm.tif` and `data/dom.tif`, box 652100,7730100,655500,7733300 (EPSG:25833).
`node bake.mjs` makes `data/city.json` and `data/ground.f32`. `node route.mjs` tests deliveries, `node races.mjs` measures races. `view/` draws it.

Data: © OpenStreetMap contributors (ODbL), © Kartverket (CC BY 4.0). Both must be named in the game when a city goes live.
