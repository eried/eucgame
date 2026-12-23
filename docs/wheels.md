# Replacing the placeholder wheels

1. Export the wheel as GLB. Units: metres. Origin: tyre contact point. Up +Y, front -Z.
2. Name the spinning part (tyre, rim) `tire`. Everything else stays still.
3. Put the file in `public/wheels/`.
4. In `public/wheels/wheels.json`, set `"model": "file.glb"` for that wheel.

No code changes. The physics uses the numbers in the same file:

| Field | Meaning |
|---|---|
| `size` | body length, width, height (m) |
| `tire.radius`, `tire.width` | tyre (m) |
| `pedal.height`, `pedal.x` | pedal top above ground, pedal centre from the middle (m). Sets the lean where it scrapes |
| `travel` | suspension (m) |
| `mass`, `battery`, `torque`, `peak`, `topMph` | kg, Wh, N·m, W, mph |
| `freeSpinMph` | speed with no torque left. Estimated |
| `wobbleMph` | where wobble starts. Game choice |

Without a model, useful photos: straight side, front, back and top, from far away with zoom, plus pedal height and width.
