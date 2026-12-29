// The tracks, in the order of the list. id: its number on EUC Stats, a new one whenever its shape changes. rival: who always rides there (rivals.js), one fixed rival per track. where: said while it loads. free: no laps, only for practice, and so far only on the nightly page; elsewhere it is shown locked
export const TRACKS = [
  { id: 2, name: 'Desert road', rival: 'gio', pic: 'assets/tracks/desert.jpg', where: 'A lonely road over golden hills. Sand blows across it, the bends tighten, and lorries come the other way.' },
  { id: 7, name: 'Lake loop', rival: 'xan', pic: 'assets/tracks/lake.jpg', where: 'Round the lake, in and out of the woods. The gravel path has room for two riders, and now and then for one.' },
  { id: 3, name: 'Race circuit', rival: 'landy', pic: 'assets/tracks/circuit.jpg', where: 'A real race track: wide tarmac, painted kerbs, braking boards, and nobody coming the other way.' },
  { id: 6, name: 'Warsaw, Poland', rival: 'wrongway', pic: 'assets/tracks/warsaw.jpg', where: 'The rain has just stopped and the sun is back. Corners of ninety degrees, traffic, and shop lights in every puddle.' },
  { id: 8, name: 'Tromsø', free: true, rival: 'gio', pic: 'assets/tracks/tromso.jpg', face: 'assets/tracks/rider-8.jpg', where: 'Every street of the town, ride where you like. Map: OpenStreetMap contributors and Kartverket.' }
]
