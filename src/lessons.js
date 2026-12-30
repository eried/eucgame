// All a new courier is told on the phone: a yellow word next to what it is about, one page after the other (App.coach). Nothing else can be tapped until it is read.
// on: the screen, when: is it the moment, pages: which button, the word. The word about the phone itself comes on the first ride (main.js, tell)
export const LESSONS = [
  { id: 'start', on: 'desk', when: q => q.job && q.steady && !q.courier.wheel, pages: [['work', 'Tap here to do some work. But you need a wheel first.'], ['market', 'You can buy wheels here.']] }
]
