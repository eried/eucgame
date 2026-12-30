// What a new courier is told, each thing once: a yellow word next to what it is about (App.coach). on: the screen, when: is it the moment, at: which button, say: the word.
export const LESSONS = [
  { id: 'market', on: 'desk', when: q => q.job && !q.courier.wheel, at: 'market', say: 'You need a wheel. Tap here to buy one.' },
  { id: 'first', on: 'shop', when: q => !q.courier.wheel, at: 'one', say: 'This one is a good start. Tap to buy it.' },
  { id: 'register', on: 'register', when: q => !!q.courier.wheel, at: 'register', say: 'Sign up to deliver food and get paid.' },
  { id: 'work', on: 'desk', when: q => q.job && q.courier.wheel && !q.courier.done && !q.run, at: 'work', say: 'Tap here to find your first order.' },
  { id: 'tag', on: 'orders', when: (q, a) => !a.o && a.offers?.length > 0, at: 'o0', say: 'Tap an order to see where it goes.' },
  { id: 'accept', on: 'orders', when: (q, a) => !!a.o, at: 'take', say: 'Slide to take this order.' },
  { id: 'stow', on: ['live', 'trip'], when: q => q.riding, y: 330, say: 'Tap beside the phone to put it away.' },
  { id: 'gohome', on: 'orders', when: (q, a) => !a.o && !q.inside && q.courier.done > 0, at: 'gohome', say: 'Go home to charge, sleep and upgrade.' },
  { id: 'tips', on: 'desk', when: q => q.job && q.courier.unseen > 0, at: 'bank', say: 'You got money. Tap to see it.' },
  { id: 'connect', on: 'wheels', when: (q, a) => a.t > .8, at: q => q.courier.wheel, say: 'Tap a wheel to connect.' }
]
