import { loadBank } from '../../server/questionBank'
import { TOPICS } from '../../shared/types'

const bank = loadBank('data/questions')

test('has 8 questions for every topic and level', () => {
  for (const { id } of TOPICS) {
    for (const level of [1, 2, 3]) {
      expect(bank.filter((q) => q.topicId === id && q.level === level), `${id} level ${level}`).toHaveLength(8)
    }
  }
})

test('has no repeated question texts', () => {
  expect(new Set(bank.map((q) => q.text)).size).toBe(144)
})

test('does not keep the right answer in the same place', () => {
  for (const index of [0, 1, 2, 3]) {
    expect(bank.filter((q) => q.correctIndex === index).length).toBeGreaterThan(20)
  }
})
