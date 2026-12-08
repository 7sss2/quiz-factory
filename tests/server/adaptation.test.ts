import { applyAnswer, initialState } from '../../server/adaptation'

const AT = '2026-01-01T00:00:00.000Z'
const run = (...answers: boolean[]) =>
  answers.reduce((state, wasCorrect) => applyAnswer(state, wasCorrect, AT).state, initialState('cinema'))

test('starts with weight 1.0 and level 2', () => {
  expect(initialState('cinema')).toMatchObject({ weight: 1, level: 2, correctStreak: 0, wrongStreak: 0 })
})

test('a wrong answer adds 0.4 to the weight', () => {
  expect(run(false).weight).toBe(1.4)
})

test('a right answer takes 0.2 off the weight', () => {
  expect(run(true).weight).toBe(0.8)
})

test('weight stays within 0.4..3.0', () => {
  expect(run(...Array(10).fill(false)).weight).toBe(3)
  expect(run(...Array(10).fill(true)).weight).toBe(0.4)
})

test('two right answers in a row raise the level and reset the streak', () => {
  expect(run(true, true)).toMatchObject({ level: 3, correctStreak: 0 })
})

test('two wrong answers in a row lower the level', () => {
  expect(run(false, false)).toMatchObject({ level: 1, wrongStreak: 0 })
})

test('a mixed pair keeps the level', () => {
  expect(run(true, false)).toMatchObject({ level: 2, correctStreak: 0, wrongStreak: 1 })
})

test('level stays within 1..3', () => {
  expect(run(true, true, true, true).level).toBe(3)
  expect(run(false, false, false, false).level).toBe(1)
})

test('counts answers', () => {
  expect(run(true, false, true)).toMatchObject({ answered: 3, correct: 2 })
})

test('does not mutate the input', () => {
  const state = initialState('cinema')
  applyAnswer(state, true, AT)
  expect(state).toEqual(initialState('cinema'))
})

test('describes the change', () => {
  expect(applyAnswer(run(true), true, AT).change).toEqual({
    topicId: 'cinema',
    at: AT,
    wasCorrect: true,
    weightBefore: 0.8,
    weightAfter: 0.6,
    levelBefore: 2,
    levelAfter: 3,
    streak: 2,
  })
})
