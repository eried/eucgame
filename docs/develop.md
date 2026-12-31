# Building EUC Game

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

A gamepad works too. Esc or the phone's back key opens the small menu: ride on, start over, sound (on, with music, off), main menu. R restart, N back to the phone, U mph or km/h, F frame rate.

- Phone: `npm run phone`, open the `https://` network address, accept the certificate, tap Play and a wheel. The steering tile switches touch and tilt; tilt asks for motion access.
- Benchmark: http://localhost:5173/?bench rides alone for 40 s and shows the result.
- Tour: http://localhost:5173/?tour causes each kind of crash, then rides a lap. `?tour=crashes` skips the lap.
- Quality: tile on the phone, or add `?q=high`, `?q=medium` or `?q=low`.
- Laptop with two GPUs: Windows may give the browser the small one. Settings > System > Display > Graphics > browser > High performance, then restart the browser. F shows the GPU in use.

## Files

- `riding.md`: how riding works, sources.
- `wheels.md`: how to put in a real wheel model.
- `src/euc.js`: ride physics. `src/ragdoll.js`: crash. `src/road.js`: road and land.
- `src/app.js`: the EUC Planet screens and the riding panel. `src/phone.js`: phone and hand. `src/hand.js`: finger joints. `tools/hand.mjs`: cuts the hand from MakeHuman. `tools/grip.mjs`: finds how the fingers hold the phone.
- `tools/bake-rider.mjs`: makes the rider (`art/rider/rider.bin`, then run `bake-lod.mjs` and `pack-art.mjs rider`) from the MakeHuman body: build, clothes, armour. Colours stay in `LOOKS` in `src/rider.js`.
- `src/rider.js`: the rider. Colours are in `LOOKS` at the top of the materials.
- `tools/bake-gio.mjs`: makes Gio's motocross helmet, goggles and sun peak (`art/rider/gio.bin`). Its paint is `motocross()` in `src/rider.js`.
- `src/board.js`: the podium and the list after a lap, and behind "Best lap" on the phone. Laps stay in the browser; with the crew pass in EUC Planet the best ones also go to [EUC Stats](https://github.com/eried/eucstats) (`services/game.py` there).
- `npm run check`: builds the game and makes sure it starts, rides, falls and ends a lap in Chrome, and that the cards fit on every screen, also sideways. Run it before every push. Needs Playwright.
- `npm test`: rides laps and causes each kind of crash, no screen needed.
- `npm run assets`: rebuilds `art/` and `public/assets` from polyhaven.com. Needs Playwright for the plants.
- `src/trees.js`: grows the trees and bushes from a few numbers each (`KINDS`). `node tools/bake-twigs.mjs` draws the twigs on them and the trees far away; run it after every change in `KINDS`.
- `art/` holds the originals of the ground and plant pictures, the sky and the riders. `node tools/pack-art.mjs [tex|plants|sky|rider]` makes the small files the game loads: AVIF for computers, half-size WebP for phones. Change a picture there, never in `public/assets`.
- `node tools/fall.mjs report.txt`: plays a fall again. In nightly the card after a fall has a "Copy" button that copies the fall as text (`src/fallnote.js`); save that text as the file.
- `tools/hear.cjs`: records the game's sound to a WAV file, for checking it without speakers.
- `src/settings.js`: switches to change by hand, such as slow motion in a crash.

## Stable and nightly

`main` is the game at https://eucgame.ried.no. The working branch is the test page at https://eucgame.ried.no/nightly/, new after every push (`npm run build -- --mode nightly`). Nightly has its own memory in the browser, and sends no laps to EUC Stats. Every track has one fixed rival (`src/tracks.js`); `?rival=landy` shows another one, and nothing is recorded then.

A release: run all checks (`npm test`, `npm run check`), then bring `main` up to the working branch. The site is built from both branches on every push, see `.github/workflows/pages.yml`.

GitHub Pages does not deploy the same commit twice, although it says so: after main was moved up to a commit that nightly already shows, the site stays old. So a release needs a commit that is not on nightly yet: make it, push it to main first and to the working branch after that. Then compare the build time and the files of https://eucgame.ried.no with a build of your own.

## Standing still

Under 2 km/h without a push the wheel stops by itself and one foot goes to the ground (`STAND` in `src/euc.js`). Pushing puts the foot back on the pedal first, then the wheel tilts and goes. Steering at a standstill turns you in steps: the foot goes ahead, wheel and body follow. `FOOT_DOWN` in `src/settings.js` is the start value, players change it under How to ride.

## Career

The food courier, a first version: one order at a time on the Warsaw loop. `CAREER` in `src/settings.js` opens it: `false` puts a padlock in the menu. `src/career.js` has the rules (offers, pay, tips, stars), `src/stops.js` the places to eat and the doors, `src/courier.js` the bag and the ring of light, `errand()` in `src/main.js` the order on the way. `src/handover.js` is the short scene when food goes into the bag or comes out; `HANDOVER` in `src/settings.js` picks how it is filmed (`short`, `cuts`, `above`, `inside`) or turns it off; `src/hands.js` poses the two hands. The career opens at home (`src/home.js`): a look round the room, the shop on the phone, the bell, the parcel, the new wheel held up. `den()` in `src/main.js` runs these scenes, `PRICE` in `src/career.js` has the made-up prices. The room is one photo all around (`tools/bake-room.mjs`), the shop's pictures are the game's own wheels (`shop.webp`, four in a row, in the order of `wheels.json`). Later visits start on the phone's own screen (`desk()` in `src/app.js`): the shop to buy and sell, EUC Planet (`garage()`) to choose the wheel and better it (`PARTS`, `tuned()` in `src/career.js`), and the delivery app, which leads to the street. Wheels marked `career` in `wheels.json` are only in the shop. The lettering on bag, boxes and shops comes from `tools/bake-signs.mjs`. Saved in the browser as `career`. `node tools/career-test.mjs` plays 200 orders on paper and rides ten.

## Tracks

`src/tracks.js` is the list, `src/places.js` the shape and look of every place, `src/setting.js` what people built there, `src/racepaint.js` what is painted on the race circuit, `src/podium.js` its podium, `src/city.js` the streets of Warsaw. `wet: true` in places.js gives a road that mirrors the street (post.js) and water instead of dust; `winter: true` the same under a grey sky with fog. The signs of Warsaw are one picture, made by `tools/bake-signs.mjs` (Windows only, it borrows the letters of installed fonts); the rooms behind the shop windows are worked out in the shader. `wide` in places.js makes the road change along the way: a gravel path of any width between solid trees (Lake loop). After a road changes, `node tools/track-maps.mjs` writes its map and facts for the loading screen (src/trackmaps.json); `?air` takes the haze away for the photo from above (public/assets/tracks/air-N.jpg). `?track=3` opens one directly; the tests take `TRACK=3 node tools/ride-test.mjs laps`. A road that changes shape needs a new number, because the scoreboard goes by it.
