// The tracks, in the order of the list. id: its number on EUC Stats, a new one whenever its shape changes. rival: who always rides there (rivals.js), one fixed rival per track. beat: what there is to do, in the Play menu. where: said while it loads. free: no laps, only for practice, and so far only on the nightly page; elsewhere it is shown locked
export const TRACKS = [
  { id: 2, name: 'Desert', rival: 'gio', beat: 'Beat Gio through the sand', pic: 'assets/tracks/desert.jpg', where: 'A lonely road over golden hills. Sand blows across it, the bends tighten, and lorries come the other way.' },
  { id: 10, name: 'Lake', rival: 'xan', beat: 'Beat Xan around the lake', pic: 'assets/tracks/lake.jpg', where: 'Round the lake, in and out of the woods. The gravel path climbs and drops between the trees, with room for two riders, and now and then for one.' },
  { id: 9, name: 'Circuit', rival: 'landy', beat: 'Beat Landy at the racetrack', pic: 'assets/tracks/circuit.jpg', where: 'The Nordschleife, a quarter of its size: one long straight, then bend after bend through the hills. Map: OpenStreetMap contributors.' },
  { id: 6, name: 'City', rival: 'wrongway', beat: 'Beat Wrong Way across Poland', pic: 'assets/tracks/warsaw.jpg', where: 'The rain has just stopped and the sun is back. Corners of ninety degrees, traffic, and shop lights in every puddle.' },
  { id: 8, name: 'Tromsø', free: true, rival: 'gio', pic: 'assets/tracks/tromso.jpg', face: 'assets/tracks/rider-8.jpg', where: 'Every street of the town, ride where you like. Map: OpenStreetMap contributors and Kartverket.' }
]
