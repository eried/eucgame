// The line on the card after a fall or a lap. No advice in here, only sarcasm. {n}: falls so far, {v}: speed at the fall, {him}: your rival, only for the end of a race
const ANY = ['The ground says hi.', 'Great dismount. Terrible landing.', 'Good news: the wheel is fine.', 'Walk it off. You have no choice.', 'Tell people it was a stunt.', 'Nobody saw that. Except everyone.', 'Have you tried golf?', 'Two wheels would have been too easy.', 'Your insurance called. They hung up.', 'Gravity: undefeated.', 'That helmet just paid for itself.', '10 for style. 0 for staying up.', 'The wheel needed some time alone.', 'Asphalt: the cheapest tattoo in town.', 'You and the wheel should see a counselor.', 'Fall number {n}. We are counting.', '{v}, no seat belt. Bold.']
const LINES = {
  cutout: ['The beeping was not music.', 'You asked for 101%. It had 100.', 'It beeped. It begged. You leaned.'],
  wobble: ['Free leg massage. Rough ending.', 'Nice dance. Who was leading?', 'The wheel said no. Many times.'],
  scrape: ['Pedals are not brakes.', 'Nice sparks. Wrong kind of fireworks.', 'You leaned on the road. It leaned back.'],
  bend: ['The road turned. You had other plans.', 'That bend has been there for years.', 'Straight on is also a choice.'],
  slide: ['Brake or turn. Pick one.', 'Your tire filed a complaint.'],
  washout: ['Gravel: tiny rocks, big opinions.', 'Off-road. Then off-wheel.', 'That was not a shortcut.'],
  sand: ['Sand is dangerous. Now you know.', 'Beach day!', 'Nice sandcastle.', 'You brought a wheel to a sandbox.'],
  bank: ['The mountain was there first.', 'The hill did not move. We checked.', 'Mountain 1, you 0.'],
  rider: ['Two wheels, one line. Bad maths.', 'Close racing. Too close.', 'You both wanted that piece of road.', 'At least you were not alone.'],
  tyres: ['Tires on the outside, tire on the inside.', 'They are there for exactly this.', 'The softest thing on this track.'],
  rail: ['The guard rail did its job. Did you?', 'Rails are for trains.'],
  car: ['The car had lights, a horn and right of way.', 'The car is fine. Thanks for asking.', 'You looked. Just not at the car.', 'That will not buff out.'],
  tree: ['Tree hugger.', 'That tree has been standing there for 80 years.'],
  house: ['Nobody was at home. Now they are.', 'You knocked. Loudly.', 'The house was there first. Since 1904.'],
  reindeer: ['The reindeer is fine. It has right of way.', 'It was here before the road.', 'Rudolf says watch the road.'],
  pole: ['The pole did not see you either.', 'One pole in the whole street. You found it.'],
  lamp: ['It was even lit.', 'The lamp post saw everything.'],
  block: ['Stairs are for feet.', 'That was solid. Good to know.'],
  post: ['You keep that. As a souvenir.', 'Marker posts mark the edge. You found it.', 'New best friend: a stick.', 'They come in pairs. Watch out.'],
  rock: ['Rock beats rider.', 'The rock did not see you either.'],
  landing: ['You flew. Briefly.', 'Frequent flyer. Zero miles.'],
  phone: ['The map was fine. The road was not in it.', 'It was moving. You were not looking.', 'One new notification: asphalt.', 'You looked at the phone. The road looked at you.', 'Screen time today: too much.', 'The order can wait. Now it has to.'],
  won: ['{him} wants a recount.', '{him} blames the battery.', 'Screenshot it. Nobody will believe you.', 'Winner. Still no trophy.'],
  lost: ['Second place. Out of two.', '{him} had time for a coffee.', 'You were robbed. By physics.', '{him} waited. Then got bored.']
}
const told = []
/** a line that fits what happened, or one that always fits; never one of the last twelve */
export function joke(why, { n = 1, v = '', him = 'Your rival' } = {}) {
  const own = LINES[why] || [], all = why === 'won' || why === 'lost' ? own : [...own, ...own, ...own, ...ANY.filter(l => (n > 2 || !l.includes('{n}')) && (v || !l.includes('{v}')))], fresh = all.filter(l => !told.includes(l)), list = fresh.length ? fresh : all
  const l = list[Math.random() * list.length | 0]; told.push(l); if (told.length > 12) told.shift(); return l.replace('{n}', n).replace('{v}', v).replace('{him}', him)
}
