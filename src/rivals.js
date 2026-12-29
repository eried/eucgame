// The riders you race. Every track gets one of its own. Real people, each in the gear they ride in, all with their yes.
// look: LOOKS in rider.js, wheel: wheels.json, paint: colours of the wheel's parts (names in kit.js), build: body size, only for the picture, style: how the body goes (FORMS in rider.js: 'hero' flies like Superman, 'carve' hangs into the bends, 'plank' leans with a straight body and quiet arms, 'low' sinks down with a hand near the ground)
// line: how the road is used when nobody is near. sweep: swings this many metres to each side on a straight, one swing in `every` seconds. cut: metres towards the inside of a bend
// wait: said about them while their track loads, one at a time
// Wheels and builds: picked by Erwin, 28 Dec 2026
export const RIVALS = {
  gio: { name: 'Gio', wheel: 'p6', livery: 'gio', style: 'hero', line: { cut: .2 }, voice: 'assets/voice/gio.json', wait: ['Gio charged to 100%. Twice.', 'Gio hates sand. Be the sand.', 'Superman called. He wants his pose back.', 'Catch Gio, or eat his dust.'] },
  landy: { name: 'Landy', wheel: 'extreme', style: 'carve', line: { sweep: 1, every: 4.4, cut: .7 }, voice: 'assets/voice/landy.json', wait: ['Landy has already done a warm-up lap. Or ten.', 'Landy counts in tenths. So should you.', 'Landy brakes late. Do not copy that yet.', 'The inside line is taken. By Landy.'] },
  xan: { name: 'Xan', wheel: 'sherman', livery: 'xan', style: 'plank', voice: 'assets/voice/xan.json', wait: ['Xan is ready. The pads match the wheel.', 'Xan leans like a plank. A fast plank.', 'Xan waved. It was not friendly.', 'Mind the lake. Xan will not fish you out.'] },       // a stock voice until Xan records the lines in person
  wrongway: { name: 'Wrong Way', wheel: 'lynx', build: { tall: .94, wide: .88 }, style: 'low', line: { sweep: .5, every: 3, cut: .5 }, voice: 'assets/voice/wrongway.json', wait: ['Wrong Way is filming. Look good.', 'Wrong Way knows the way. Probably.', 'Smile. You are in somebody\'s video.', 'One hand for the camera, none for the brakes.'] }
}
