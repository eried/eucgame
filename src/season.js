// The year in Tromsø: how much snow lies, how green and how yellow the birches are, by the day of the year. Everything in the town reads these numbers, so no house has to be built again.
import { uniform } from 'three/tsl'

const ramp = (d, a, b) => { const t = Math.min(1, Math.max(0, (d - a) / (b - a))); return t * t * (3 - 2 * t) }
/** a day of the year as 0 to 365; -4 is the 28th of December */
export const yearDay = d => ((d % 365.25) + 365.25) % 365.25
/** snow, leaf (how many are on the trees), gold (how yellow), grass (how green), fur (the reindeer's summer coat), yule (stars and strings of light), cloud (how much of the sky is covered, another every day): 0 to 1 */
export function season(date) {
  const d = yearDay(date), up = (a, b) => ramp(d, a, b), hump = (a, b, c, e) => up(a, b) * (1 - up(c, e))
  return { snow: 1 - hump(100, 142, 286, 326), leaf: hump(139, 160, 264, 288), gold: hump(234, 262, 330, 340), grass: hump(128, 158, 250, 290), fur: hump(150, 182, 262, 296), yule: d < 14 || d > 331 ? 1 : 0, cloud: .12 + .68 * Math.abs(Math.sin(Math.floor(d) * 12.9898) * 43758.5453 % 1) }
}
/** the day after this one. hours: how many hours of the town's clock he was out, hour: real seconds each takes, year: real hours a whole year of work takes */
export const later = (date, hours, hour, year) => date + Math.max(1, Math.max(0, hours) * hour / 3600 / year * 365.25)

export const SNOW = uniform(1), LEAF = uniform(0), GOLD = uniform(0), GRASS = uniform(0), YULE = uniform(1), CLOUD = uniform(.4)
