# eucgame

Electric unicycle ride in the browser. Three.js on WebGPU. First playable prototype.

Play: https://eucgame.ried.no

## Run

Needs Node 20.19 or newer.

```bash
npm install && npm start
```

Opens http://localhost:5173 in the browser. The menu is the EUC Planet app on the rider's phone: tap Play, tap a wheel, ride. Keys: Enter, arrows, Enter.

| | Keys | Phone |
|---|---|---|
| Roll | | touch and hold anywhere |
| Punch | Up, W | slide up |
| Brake | Down, S, Space | slide down |
| Carve | Left, Right (A, D) | slide sideways, or tilt |

A gamepad works too. Esc or the phone's back key opens the small menu: ride on, start over, sound, change wheel. R restart, N back to the phone, U mph or km/h, F frame rate.

- Phone: `npm run phone`, open the `https://` network address, accept the certificate, tap Play and a wheel. The steering tile switches touch and tilt; tilt asks for motion access.
- Benchmark: http://localhost:5173/?bench rides alone for 40 s and shows the result.
- Tour: http://localhost:5173/?tour causes each kind of crash, then rides a lap. `?tour=crashes` skips the lap.
- Quality: tile on the phone, or add `?q=high`, `?q=medium` or `?q=low`.
- Laptop with two GPUs: Windows may give the browser the small one. Settings > System > Display > Graphics > browser > High performance, then restart the browser. F shows the GPU in use.

## Files

- `docs/riding.md`: how riding works, sources.
- `docs/wheels.md`: how to put in a real wheel model.
- `src/euc.js`: ride physics. `src/ragdoll.js`: crash. `src/road.js`: road and land.
- `src/app.js`: the EUC Planet screens and the riding panel. `src/phone.js`: phone and hand. `src/hand.js`: finger joints. `tools/hand.mjs`: cuts the hand from MakeHuman. `tools/grip.mjs`: finds how the fingers hold the phone.
- `tools/bake-rider.mjs`: makes the rider (`public/assets/rider/rider.bin`) from the MakeHuman body: build, clothes, armour. Colours stay in `LOOKS` in `src/rider.js`.
- `src/rider.js`: the rider. Colours are in `LOOKS` at the top of the materials.
- `src/board.js`: the podium and the list after a lap, and behind "Best lap" on the phone. Laps stay in the browser. When EUC Stats has the game's board, the crew pass in EUC Planet saves them there (`tools/eucstats-scores.patch` is its side, waiting to go in).
- `npm run check`: builds the game and makes sure it starts, rides, falls and ends a lap in Chrome. Run it before every push. Needs Playwright.
- `npm test`: rides laps and causes each kind of crash, no screen needed.
- `npm run assets`: rebuilds `public/assets` from polyhaven.com. Needs Playwright for the plants. `tools/pack-low.mjs` makes the half-size set phones load.
- `tools/hear.cjs`: records the game's sound to a WAV file, for checking it without speakers.

## Credits

The rider to beat is Gio, of [Wheel In Motion](https://www.youtube.com/@RealWheelInMotion). Thanks for the InMotion P6 testing.

Sky, textures and plants: [Poly Haven](https://polyhaven.com/license), CC0. App design: [EUC Planet](https://github.com/eried/eucplanet), MIT, redrawn here. Rider's body and hands: [MakeHuman](https://github.com/makehumancommunity/makehuman) base mesh, [CC0](https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.ASSETS.md); clothes, armour, pose and skin are made here. Icons: Material Icons, Apache-2.0. Fonts: Roboto, Orbitron (titles) and Russo One (loading line, podium), OFL-1.1. Everything else is own code. Look inspired by [Low Sun](https://claude.ai/artifact/WfpTw8v4z8oeo58bimeKEn) by @brandongalang; none of its code or assets are used.
