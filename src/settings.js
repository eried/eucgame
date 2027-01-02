// Switches to change by hand. Save, build, done.

/** the test page, eucgame.ried.no/nightly/: its own memory, nothing goes to EUC Stats */
export const NIGHTLY = import.meta.env?.MODE === 'nightly', STORE = NIGHTLY ? 'euc-nightly' : 'euc'

/** Career, the food courier. false: a padlock in the menu */
export const CAREER = true

/** The northern lights over Tromsø at night, and their green on the snow. 1 is spectacular, .4 a quiet night, 0 none */
export const AURORA = 1

/** Reindeer by the road in Tromsø, near the bridge and out of town. Cars wait for them */
export const REINDEER = true

/** Tromsø has a day that runs: so many real seconds are one hour there. In December it is dark after five minutes */
export const HOUR = 60

/** the lamps of cars and of your wheel light the road ahead when it is dark: 1 as built, 0 none, 2 twice as strong */
export const HEADLIGHTS = 1

/** A whole year of the career takes about so many hours of riding: every night at home jumps some days or weeks ahead, through snow, spring, midnight sun and autumn */
export const YEAR = 4

/** Trees, walls and cars stop you or push you aside when you are slow. into: how fast you may ride straight at one, m/s (5.5 = 20 km/h), v: how fast you may go past it when you touch it. Faster is a fall.
 *  full: from this speed a fall is as wild as it gets; slower ones are smaller, he goes down where he stands */
export const NUDGE = { into: 5.5, v: 8, full: 11 }

/** Slow motion with a whoosh and a deep drone when you crash. false: crashes look and sound as before */
export const CRASH_SLOWMO = true

/** from: only above this speed, m/s (6 = 13 mph). speed: 1 is real time. start, hold: real seconds before it begins, and how long it lasts */
export const SLOWMO = { from: 6, speed: .2, start: .1, hold: 1.7 }

/** Specks of dust and short strokes that fly past the camera when you ride fast. They showed as thin pale lines over the road and the sky, like scratches on the picture. 0 none, 1 as strong as before */
export const SPEED_DUST = 0

/** Old jets come low over the Russian track. FIRST: seconds until the first ones, EVERY: seconds between two visits, about */
export const JETS = true, FIRST = 14, EVERY = 75

/** The card after a crash: drag through the last seconds and see the fall again from above, where it hurt, and your line with its grip. false: only the graph */
export const CRASH_REPLAY = true
/** ... and a finger on the picture tilts the view this far, degrees. Let go and it sinks back like honey. 0: it stays still */
export const CRASH_TILT = 20

/** The cloud when the wheel hits the ground and bounces, after a crash or a jump. 1 is a lot, .3 a little, 0 none */
export const BOUNCE_DUST = 1

/** After a short fall (slow, against a car or a road post) the camera sometimes follows the wheel instead of you, more often the livelier the wheel. false: always you */
export const WHEEL_CAMERA = true

/** chance: about one short fall in five, up to twice that when the wheel jumps around more than you. slow: up to this speed a fall counts as short, m/s */
export const WHEELCAM = { chance: .2, slow: 9 }

/** The big one: a fast crash, you stop right there and the wheel goes on alone. The camera cuts to the wheel in slow motion, bouncing and throwing sparks.
 *  from: only above this speed, m/s (10 = 22 mph). often: how many of these crashes show it, 0 to 1, never two in a row. speed: 1 is real time. hold: real seconds */
export const WHEELFILM = { from: 10, often: .65, speed: .28, hold: 3 }

/** The light that runs over the glass of the phone when it comes up. 1 is a lot, .3 a little, 0 none */
export const GLASS_GLARE = 1
// how hard he brakes by himself while you look at the phone and touch nothing else. 0 = he rolls on
export const PHONE_BRAKE = .3
/** You look at the phone while riding and touch nothing else: he rides on by himself, in his lane, and stops before whatever is in the way. speed: what he slows down to, m/s (4.2 = 15 km/h), slow: how gently, m/s every second. false: he only rolls out and stops, as hard as PHONE_BRAKE */
export const PHONE_RIDE = { speed: 4.2, slow: 1.8 }

/** The automatic camera (Auto, the one a new player starts with). It goes up at once and comes down one place at a time. bend: how hard a bend pushes to the side, m/s², for normal, raised and high; bendIn: from how many seconds before it. carIn: the same for what is in the way. slow: under this speed it stays normal, m/s. low, down: seconds of quiet before it goes low, or one place down. tail: seconds behind somebody in the same lane for normal and raised. Between these the camera rises bit by bit. pass: how far up for somebody in the other lane (1 normal, 2 raised). hold: seconds it stays up, sink: places per second on the way down */
export const AUTO_LENS = { bend: [4, 11, 20], bendIn: [2.8, 1.7, .9], carIn: [3.5, 2, 1], slow: 6, fast: 8, town: 12.5, low: 1, down: 3, free: 2.5, clear: 1.8, tail: [1.8, .8], pass: 1.3, hold: .5, sink: .8 }
/** How high the camera rides, lowest first. up, back: metres added to the usual place, aim: how much lower it looks. The player changes it on the phone (Camera), with a second finger (slide up or down, to the side for Auto) or with C */
export const HEIGHTS = [{ name: 'Low', up: -.30, back: .05, aim: .02 }, { name: 'Normal', up: 0, back: 0, aim: 0 }, { name: 'Raised', up: .75, back: .55, aim: -.16 }, { name: 'High', up: 2.2, back: 1.7, aim: -.45 }]

/** The foot that goes down when you stop: 'right' or 'left'. This is the start value; players change it on the phone, under How to ride */
export const FOOT_DOWN = 'right'

/** The short scene when food goes into the bag or comes out: 'above' (one look down into the bag), 'cuts' (quick pictures from different sides), 'inside' (the camera lies in the bag), or false: none */
export const HANDOVER = 'short'
