# eucgame

Electric unicycle ride in the browser. Three.js on WebGPU. First playable prototype.

## Run

Needs Node 20.19 or newer.

```bash
npm install && npm start
```

Opens http://localhost:5173 in the browser. The menu is the EUC Planet app on the rider's phone: tap Play, tap a wheel, ride. Keys: Enter, arrows, Enter.

| | Keys | Phone |
|---|---|---|
| Punch | Up, W | hold upper half |
| Brake | Down, S, Space | hold lower half |
| Carve | Left, Right (A, D) | tilt |

R restart, N back to the phone, U mph or km/h, F frame rate.

- Phone: `npm run phone`, open the `https://` network address, accept the certificate, tap Play and a wheel, allow motion.
- Benchmark: http://localhost:5173/?bench rides alone for 40 s and shows the result.
- Tour: http://localhost:5173/?tour causes each kind of crash, then rides a lap. `?tour=crashes` skips the lap.
- Quality: tile on the phone, or add `?q=high`, `?q=medium` or `?q=low`.
- Laptop with two GPUs: Windows may give the browser the small one. Settings > System > Display > Graphics > browser > High performance, then restart the browser. F shows the GPU in use.

## Files

- `docs/riding.md`: how riding works, sources.
- `docs/wheels.md`: how to put in a real wheel model.
- `src/euc.js`: ride physics. `src/ragdoll.js`: crash. `src/road.js`: road and land.
- `src/app.js`: the EUC Planet screens and the riding panel. `src/phone.js`: phone and hand. `tools/grip.mjs`: finds how the fingers hold it.
- `npm test`: rides laps and causes each kind of crash, no screen needed.
- `npm run assets`: rebuilds `public/assets` from polyhaven.com. Needs Playwright for the plants.

## Credits

Sky, textures and plants: [Poly Haven](https://polyhaven.com/license), CC0. App design: [EUC Planet](https://github.com/eried/eucplanet), MIT, redrawn here. Hand: generic hand from [@webxr-input-profiles/assets](https://www.npmjs.com/package/@webxr-input-profiles/assets), MIT, reshaped here. Icons: Material Icons, Apache-2.0. Font: Roboto, OFL-1.1. Everything else is own code. Look inspired by [Low Sun](https://claude.ai/artifact/WfpTw8v4z8oeo58bimeKEn) by @brandongalang; none of its code or assets are used.
