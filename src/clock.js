// The time of the town: how high the sun stands over Tromsø on a day of the year, at an hour.
const RAD = Math.PI / 180, LAT = 69.65 * RAD
/** height of the sun over the horizon in degrees, and where it stands (0 north, 90 east). day: 0 is the first of January; hour: by the sun, 12 is noon */
export function sunAt(day, hour) {
  const dec = -23.44 * RAD * Math.cos((day + 10) / 365.25 * 2 * Math.PI), a = (hour - 12) * 15 * RAD, y = Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(a)
  return { el: Math.asin(y) / RAD, az: (Math.atan2(Math.sin(a), Math.cos(a) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT)) / RAD + 180 + 360) % 360 }
}
/** a day of work begins at this hour */
export const MORNING = 10.5
/** 14.25 -> 14:15 */
export const hands = h => { const m = Math.floor((((h % 24) + 24) % 24) * 60 + 1e-6); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') }
