// Switches to change by hand. Save, build, done.

/** the test page, eucgame.ried.no/nightly/: its own memory, nothing goes to EUC Stats, any rival */
export const NIGHTLY = import.meta.env?.MODE === 'nightly', STORE = NIGHTLY ? 'euc-nightly' : 'euc'

/** Slow motion with a whoosh and a deep drone when you crash. false: crashes look and sound as before */
export const CRASH_SLOWMO = true

/** from: only above this speed, m/s (6 = 13 mph). speed: 1 is real time. start, hold: real seconds before it begins, and how long it lasts */
export const SLOWMO = { from: 6, speed: .2, start: .1, hold: 1.7 }

/** After a short fall (slow, against a car or a road post) the camera sometimes follows the wheel instead of you, more often the livelier the wheel. false: always you */
export const WHEEL_CAMERA = true

/** chance: about one short fall in five, up to twice that when the wheel jumps around more than you. slow: up to this speed a fall counts as short, m/s */
export const WHEELCAM = { chance: .2, slow: 9 }

/** The big one: a fast crash, you stop right there and the wheel goes on alone. The camera cuts to the wheel in slow motion, bouncing and throwing sparks.
 *  from: only above this speed, m/s (10 = 22 mph). often: how many of these crashes show it, 0 to 1, never two in a row. speed: 1 is real time. hold: real seconds */
export const WHEELFILM = { from: 10, often: .65, speed: .28, hold: 3 }
