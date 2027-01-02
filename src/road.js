// The ground you ride on. Everything that needs it asks this file: a closed loop (loop.js), or a whole town (streets.js), which comes with a file of its own and is only fetched when you go there.
import * as LOOP from './loop.js'
const M = LOOP.TRACK === 8 ? await import('./streets.js') : LOOP
/** true where you ride free through streets, without laps */
export const TOWN = !!M.TOWN
export const { TRACK, PLACE, DESERT, CITY, WINTER, WET, HALF, LANE, SHOULDER, WATER, PIN, LENGTH, N, X, Y, Z, TX, TZ, CURV, BANK, GRADE, WIDE, PATH, LAKE, VAL, SAND, RAIL, RAIL_LAT, frame, heading, project, land, sandy, sand, height, normalAt, surface, forest, railAt, railLat, railPost, along, START, NAMES, NAME } = M
/** a metre of the road that the world was made for (long metres round), on the track that is ridden now: drawn tracks have any length */
export const scaled = (s, long) => M.PLACE.mine ? s * M.N / long : s
/** only in a town, for the map (map.js) */
export const { KIND, LEVEL, ROAD, ROADS, lampAt, HOUSES, FOOD, AREAS, TILE, within, key } = M
