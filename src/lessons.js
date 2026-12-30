// All a new courier is told: where the work is, that it takes a wheel, and (main.js, hint) where the phone is on the first ride. A yellow word next to what it is about (App.coach).
// on: the screen, when: is it the moment, at: which button, say: the word. Shown once; stay: for as long as it is true
export const LESSONS = [
  { id: 'sign', on: 'desk', when: q => q.job && !q.courier.wheel, at: 'work', say: 'Sign up here to do some work.' },
  { id: 'buy', on: 'register', stay: true, when: q => !q.courier.wheel, at: 'market', say: 'You need a wheel first. Here you can find wheels to buy.' },
  { id: 'find', on: 'desk', stay: true, when: q => q.job && !q.courier.wheel, at: 'market', say: 'Here you can find wheels to buy.' }
]
