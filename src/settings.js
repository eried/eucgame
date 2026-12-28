// Switches to change by hand. Save, build, done.

/** Slow motion with a whoosh and a deep drone when you crash. false: crashes look and sound as before */
export const CRASH_SLOWMO = true

/** from: only above this speed, m/s (6 = 13 mph). speed: 1 is real time. start, hold: real seconds before it begins, and how long it lasts */
export const SLOWMO = { from: 6, speed: .2, start: .1, hold: 1.7 }

/** After a short fall (slow, against a car or a road post) the camera sometimes follows the wheel instead of you, more often the livelier the wheel. false: always you */
export const WHEEL_CAMERA = true

/** chance: about one short fall in five, up to twice that when the wheel jumps around more than you. slow: up to this speed a fall counts as short, m/s */
export const WHEELCAM = { chance: .2, slow: 9 }
