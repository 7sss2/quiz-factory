import { initialState } from '../../server/adaptation'
import { pickQuestion } from '../../server/selection'
import type { Level, Question, TopicId, TopicState } from '../../shared/types'

const question = (topicId: TopicId, level: Level, n: number): Question => ({
  id: `${topicId}-${level}-${n}`,
  topicId,
  level,
  text: `${topicId} ${level} ${n}`,
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 0,
  explanation: 'x',
})

const bank = (['cinema', 'music'] as const).flatMap((topic) =>
  ([1, 2, 3] as const).flatMap((level) => [question(topic, level, 1), question(topic, level, 2)]),
)
const everyId = new Set(bank.map((q) => q.id))
const seen = (ids: string[]) => new Map(ids.map((id, index) => [id, index + 1]))
const cinemaIds = bank.filter((q) => q.topicId === 'cinema').map((q) => q.id)

type Args = Parameters<typeof pickQuestion>[0]
const pick = (over: Partial<Args> = {}) =>
  pickQuestion({
    bank,
    states: [initialState('cinema'), initialState('music')],
    topics: ['cinema'],
    usedIds: new Set(),
    lastShown: new Map(),
    random: () => 0,
    ...over,
  })

test('picks topics in proportion to weight', () => {
  const states: TopicState[] = [{ ...initialState('cinema'), weight: 3 }, initialState('music')]
  const both = { states, topics: ['cinema', 'music'] as TopicId[] }
  const first = pick({ ...both, random: () => 0.74 })
  const second = pick({ ...both, random: () => 0.76 })
  expect(first.reason).toMatchObject({ topicId: 'cinema', chance: 0.75, weight: 3 })
  expect(second.reason).toMatchObject({ topicId: 'music', chance: 0.25, weight: 1 })
})

test('picks an unseen question of the current level', () => {
  const result = pick()
  expect(result.question.level).toBe(2)
  expect(result.reason).toMatchObject({ kind: 'fresh', level: 2, questionLevel: 2 })
})

test('falls back to the nearest level, lower first', () => {
  const result = pick({ lastShown: seen(['cinema-2-1', 'cinema-2-2']) })
  expect(result.reason).toMatchObject({ kind: 'near-level', level: 2, questionLevel: 1 })
})

test('repeats the least recently shown when all were seen', () => {
  const order = ['cinema-3-2', ...cinemaIds.filter((id) => id !== 'cinema-3-2')]
  const result = pick({ lastShown: seen(order) })
  expect(result.question.id).toBe('cinema-3-2')
  expect(result.reason.kind).toBe('repeat')
})

test('never returns a question already used in this quiz', () => {
  const usedIds = new Set(cinemaIds.filter((id) => id !== 'cinema-3-1'))
  for (const random of [0, 0.999]) {
    expect(pick({ usedIds, random: () => random }).question.id).toBe('cinema-3-1')
  }
})

test('ignores topics that were not selected', () => {
  for (const random of [0, 0.999]) {
    expect(pick({ topics: ['music'], random: () => random }).question.topicId).toBe('music')
  }
})

test('throws when nothing is left', () => {
  expect(() => pick({ usedIds: everyId })).toThrow()
})
