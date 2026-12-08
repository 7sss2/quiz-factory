import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initialState } from '../../server/adaptation'
import { createStore } from '../../server/store'
import type { Change } from '../../shared/types'

const P = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const changed = { ...initialState('cinema'), weight: 2.2, level: 3 as const }
const change = (n: number): Change => ({
  topicId: 'cinema',
  at: `2026-01-01T00:00:${String(n).padStart(2, '0')}.000Z`,
  wasCorrect: true,
  weightBefore: 1,
  weightAfter: 0.8,
  levelBefore: 2,
  levelAfter: 2,
  streak: 1,
})
const quiz = { id: 'q1', topics: ['cinema' as const], length: 5, askedIds: ['a'], currentId: 'a', reason: null, score: 0, changes: [] }

test('returns six initial states for a new profile', () => {
  const states = createStore(':memory:').getStates(P)
  expect(states).toHaveLength(6)
  expect(states[0]).toEqual(initialState('cinema'))
})

test('keeps data after the file is reopened', () => {
  const path = join(mkdtempSync(join(tmpdir(), 'db-')), 'nested', 'quiz.db')
  const first = createStore(path)
  first.saveState(P, changed)
  first.saveQuiz(P, quiz)
  first.close()

  const second = createStore(path)
  expect(second.getStates(P)[0]).toEqual(changed)
  expect(second.getQuiz(P)).toEqual(quiz)
  second.close()
})

test('keeps profiles apart', () => {
  const store = createStore(':memory:')
  store.saveState(P, changed)
  expect(store.getStates(OTHER)[0]).toEqual(initialState('cinema'))
  expect(store.getQuiz(OTHER)).toBeNull()
})

test('returns the journal newest first and limited', () => {
  const store = createStore(':memory:')
  for (let n = 1; n <= 35; n++) store.addChange(P, change(n))
  const journal = store.getJournal(P)
  expect(journal).toHaveLength(30)
  expect(journal[0]).toEqual(change(35))
  expect(store.getJournal(P, 2)).toEqual([change(35), change(34)])
})

test('remembers the order questions were shown in', () => {
  const store = createStore(':memory:')
  store.markShown(P, 'a')
  store.markShown(P, 'b')
  store.markShown(P, 'a')
  const shown = store.getLastShown(P)
  expect(shown.get('a')!).toBeGreaterThan(shown.get('b')!)
})

test('reset clears everything for one profile only', () => {
  const store = createStore(':memory:')
  for (const id of [P, OTHER]) {
    store.saveState(id, changed)
    store.addChange(id, change(1))
    store.saveQuiz(id, quiz)
    store.markShown(id, 'a')
  }
  store.reset(P)
  expect(store.getStates(P)[0]).toEqual(initialState('cinema'))
  expect(store.getJournal(P)).toEqual([])
  expect(store.getQuiz(P)).toBeNull()
  expect(store.getLastShown(P).size).toBe(0)
  expect(store.getStates(OTHER)[0]).toEqual(changed)
  expect(store.getJournal(OTHER)).toHaveLength(1)
})

test('rolls back a failed transaction', () => {
  const store = createStore(':memory:')
  expect(() =>
    store.transaction(() => {
      store.saveState(P, changed)
      throw new Error('boom')
    }),
  ).toThrow('boom')
  expect(store.getStates(P)[0].weight).toBe(1)
})
