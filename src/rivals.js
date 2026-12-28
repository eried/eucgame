// The riders you race. Every track gets one of its own. Real people, each in the gear they ride in, all with their yes.
// look: LOOKS in rider.js, wheel: wheels.json, paint: colours of the wheel's parts (names in kit.js), build: body size, only for the picture, style: how the arms go ('hero': one fist ahead, 'carve': both arms reach into the bend, 'low': a hand near the ground)
// Only Gio races for now; the others are previews (?rival=landy) and nothing is recorded then. Wheels and builds are guesses until Erwin has picked
export const RIVALS = {
  gio: { name: 'Gio', wheel: 'p6', livery: 'gio', style: 'hero', voice: 'assets/voice/gio.json' },
  landy: { name: 'Landy', wheel: 'extreme', build: { tall: .97, wide: .92 }, style: 'carve', voice: 'assets/voice/landy.json' },
  xan: { name: 'Xan', wheel: 'sherman', paint: { dark: 0x14b4c4, red: 0xe0217f, pad: 0x121314 }, voice: 'assets/voice/xan.json' },       // records the lines in person, no made voice
  wrongway: { name: 'Wrong Way', wheel: 'lynx', build: { tall: .94, wide: .88 }, style: 'low', voice: 'assets/voice/wrongway.json' }
}
