# The wheels

Thirteen wheels. Twelve were picked by who rides what on [EUC Stats](https://eucstats.ried.no). SV168 is the hand-built race wheel from [svwheel.com](https://svwheel.com); its numbers are the published specs (168 V, 2400 Wh, 38 kg, Fastace 90 mm, peak 20–30 kW). The game uses the 14″ Sherman S motor: free spin 90 mph. The dial top is the 136 km/h record. Torque is not published. Bodies are built in code (`src/bodies.js`, parts in `src/kit.js`), traced from side photos, except SV168, whose shell is a stand-in from those sizes. No photo or logo is in the repo.

| Wheel | V | Wh | W rated / peak | kg | Top | Tyre | Source |
|---|---|---|---|---|---|---|---|
| InMotion V14 Pro | 134.4 | 2400 | 4000 / 9000 | 39 | 50 mph | 3.0-12 | [page](https://555eucriders-com.pages.dev/en/wheels/models/inmotion-v14-pro/) |
| LeaperKim Lynx S | 151.2 | 2700 | 3800 / 10000 | 42.5 | 62 | 80/90-14 | [page](https://555eucriders-com.pages.dev/en/wheels/models/leaperkim-lynx-s/) |
| LeaperKim Oryx | 176.4 | 4700 | 4200 / 10500 | 57.5 | 68 | 3.5-16 | [page](https://555eucriders-com.pages.dev/en/wheels/models/leaperkim-oryx/) |
| Begode Extreme | 134.4 | 2400 | 3500 / est. | 39 | 50 | 3.0-12 | [page](https://555eucriders-com.pages.dev/en/wheels/models/begode-extreme/) |
| Begode Blitz Pro | 168 | 3000 | 4500 / 8500 | 42 | 62 | 80/90-14 | [page](https://555eucriders-com.pages.dev/en/wheels/models/begode-blitz-pro/) |
| Begode Panther | 168 | 4400 | 5000 / est. | 52.6 | 62 | 80/90-17 | [page](https://555eucriders-com.pages.dev/en/wheels/models/begode-panther/) |
| Nosfet Aeon | 151.2 | 1300 | / 8000 | 29 | 40 | 3.0-12 | [page](https://555eucriders-com.pages.dev/en/wheels/specs/nosfet-aeon) |
| Nosfet Apex | 151.2 | 2700 | / 8000 | 38.8 | 56 | 2.75-14 | [page](https://555eucriders-com.pages.dev/en/wheels/specs/nosfet-apex) |
| LeaperKim Sherman L | 151.2 | 4000 | / 8000 | 46.5 | 57 | 80/90-14 | [page](https://555eucriders-com.pages.dev/en/wheels/specs/leaperkim-sherman-l) |
| KingSong S22 Pro | 126 | 2220 | / 8500 | 35 | 43 | 2.75-14 | [page](https://555eucriders-com.pages.dev/en/wheels/specs/kingsong-s22-pro) |
| Begode Mten4 | 84 | 750 | / 1500 | 13 | 25 | 11 in | [page](https://ewheels.com/products/mten4) |
| InMotion P6 | 235.2 | 4200 | 6000 / 20000 | 51 | 93 | street 14 | [page](https://555eucriders-com.pages.dev/en/wheels/models/inmotion-p6/) |
| SV168 | 168 | 2400 | — / 25000 | 38 | 85 | Shinko 244 2.75-14 | [svwheel.com](https://svwheel.com) |

Estimated, no source found: torque of the Lynx, Oryx, Extreme, Blitz, Panther, Sherman L, Apex, Aeon, Mten4 and SV168, peak power of the Extreme and the Panther, free spin of the V14, P6 and Apex, the Mten4's tyre size, every wobble speed and sag. SV168 peak in the game is the middle of the published 20–30 kW. Sources disagree on the Sherman L's top speed (56 to 59), the S22 Pro's torque (160 or 250 N·m) and the Aeon's peak power (4600 or 8000 W). Pedal heights are measured on the photos, minus the sag.

## Your own model

1. Export the wheel as GLB. Units: metres. Origin: tyre contact point. Up +Y, front -Z.
2. Name the spinning part (tyre, rim) `tire`. Everything else stays still.
3. Put the file in `public/wheels/`.
4. In `public/wheels/wheels.json`, set `"model": "file.glb"` for that wheel.

No code changes. The physics uses the numbers in the same file. `feel()` in `src/euc.js` turns them into push, brakes, how fast the wheel leans over, suspension and grip, so a light wheel is quick and a heavy one takes its time:

| Field | Meaning |
|---|---|
| `size` | body length, width, height (m) |
| `tire.radius`, `tire.width` | tyre (m) |
| `pedal.height`, `pedal.x` | pedal top above ground, pedal centre from the middle (m). Sets the lean where it scrapes |
| `travel`, `sag` | suspension (m), and how far it sinks under the rider |
| `volts` | full battery, shown on the phone |
| `mass`, `battery`, `torque`, `peak`, `topMph` | kg, Wh, N·m, W, mph |
| `freeSpinMph` | speed with no torque left. Estimated |
| `wobbleMph` | where wobble starts. Game choice |
| `feel` | optional: overrules `feel()`, for example `{ "push": 6.5 }` (m/s²) |
| `est` | which of the numbers are estimates |

Without a model, useful photos: straight side, front, back and top, from far away with zoom, plus pedal height and width.
