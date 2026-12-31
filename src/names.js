// The signs over the shops in Tromsø. Every name is a joke, none is a real shop. tools/bake-shops.mjs draws them, each with a logo of its own, townwork.js hangs them up.
// room: which picture is behind the glass (tools/rooms.html): 0 groceries, 1 bakery, 2 clothes, 3 restaurant, 4 bar, 5 books, 6 hairdresser, 7 skis
/** [name, room] */
const LIST = [
  // the places that cook, as they are called in the app (doors.js)
  ['Pizza Hytta', 3], ["Dominoh's", 3], ['Crust Issues', 3], ['Pepperphony', 3], ['Rice & Shine', 4], ['Soy Sorry', 4], ['Miso Hungry', 4], ['Bad Tempura', 4], ['Fishy Business', 4], ['Spit Happens', 3], ['Kebab Marley', 3], ['Garlic Breath', 3], ['Abra Kebabra', 3], ['Wrap Battle', 3], ['Cod Almighty', 3], ['Fish & Chill', 4], ['Fifty Shades of Whale', 3], ['Mackerel Jackson', 4], ['Frost Bitten', 3], ['Bun Intended', 1], ['Bread Pitt', 1], ['Loaf Actually', 1], ['Glutenberg', 1], ['Roll With It', 1], ['Midnight Sunburn', 1], ['Aurora Bore-Alice', 1], ['Cold Borscht', 3], ['Beets Me', 3], ['Pierogi Rodeo', 3], ['Comrade Dumpling', 4], ['Bar Bambi-No', 4], ['Troll Toll', 4],
  // the others
  ['Is i magen', 1], ['Ull & Tull', 2], ['Klipp & Lim', 6], ['Sko & Sånt', 2], ['Mørketid Lamper', 4], ['Bok & Bølge', 5], ['Gull & Gråstein', 2], ['Kaffe & Kaos', 1], ['Glatt Is Sport', 7], ['Våt Vott', 2], ['Ting & Tang', 5], ['Tran & Trøst', 0], ['Hår i suppa', 6], ['Snø på salg', 7], ['Nesten Gratis', 0], ['Døgnvill 24/7', 0], ['Brunost & Bensin', 0], ['Fjellvettig', 7], ['Pent Brukt', 2], ['Stille Natt Senger', 2], ['Kald Fisk', 0], ['Hjultema', 7], ['Ned Bakken', 7], ['Tørrprat', 5], ['Harry & Handel', 0], ['Kortreist Kaffe', 1]
]
export const SIGNS = LIST.map(q => q[0]), ROOM = LIST.map(q => q[1]), NAME = new Map(SIGNS.map((n, i) => [n, i])), FOODS = NAME.get('Troll Toll') + 1
