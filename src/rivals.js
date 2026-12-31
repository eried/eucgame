// The riders you race. Every track gets one of its own. Real people, each in the gear they ride in, all with their yes.
// look: LOOKS in rider.js, wheel: wheels.json, paint: colours of the wheel's parts (names in kit.js), build: body size, only for the picture, style: how the body goes (FORMS in rider.js: 'hero' flies like Superman, 'carve' hangs into the bends, 'plank' leans with a straight body and quiet arms, 'low' sinks down with a hand near the ground)
// line: how the road is used when nobody is near. sweep: swings this many metres to each side on a straight, one swing in `every` seconds. cut: metres towards the inside of a bend
// short: for the riding display and the speech bubble, if the name is long
// Wheels and builds: picked by Erwin, 28 Dec 2026
export const RIVALS = {
  gio: { name: 'Gio', wheel: 'p6', livery: 'gio', style: 'hero', line: { cut: .2 }, voice: 'assets/voice/gio.json' },
  landy: { name: 'Landy', wheel: 'extreme', style: 'carve', line: { sweep: 1, every: 4.4, cut: .7 }, voice: 'assets/voice/landy.json' },
  xan: { name: 'Xan', wheel: 'sherman', livery: 'xan', style: 'plank', voice: 'assets/voice/xan.json' },       // a stock voice until Xan records the lines in person
  wrongway: { name: 'Wrong Way', short: 'WW', wheel: 'lynx', build: { tall: .94, wide: .88 }, style: 'low', line: { sweep: .5, every: 3, cut: .5 }, voice: 'assets/voice/wrongway.json' },
  ilya: { name: 'Ilya', wheel: 's18', paint: { rear: 0xe2e4e4 }, tune: { topMph: 43, freeSpinMph: 65, peak: 8500, torque: 230, wobbleMph: 34 }, pack: true, style: 'plank', line: { sweep: .35, every: 5, cut: .6 }, voice: 'assets/voice/ilya.json' }       // his own badge: src/badge.js, not the logo of his app
}
