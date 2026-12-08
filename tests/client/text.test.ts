import { describeChange, describeReason } from '../../src/text'
import type { Change, PickReason } from '../../shared/types'

const change: Change = {
  topicId: 'cinema', at: '', wasCorrect: true,
  weightBefore: 0.8, weightAfter: 0.6, levelBefore: 2, levelAfter: 3, streak: 2,
}

test('explains a level change', () => {
  expect(describeChange(change)).toBe('Кино: вес 0.8 → 0.6, сложность средняя → высокая (2 верных подряд)')
})

test('explains a level drop', () => {
  expect(describeChange({ ...change, wasCorrect: false, weightBefore: 1.4, weightAfter: 1.8, levelAfter: 1 })).toBe(
    'Кино: вес 1.4 → 1.8, сложность средняя → низкая (2 ошибки подряд)',
  )
})

test('explains a weight-only change', () => {
  expect(describeChange({ ...change, wasCorrect: false, weightBefore: 1, weightAfter: 1.4, levelAfter: 2, streak: 1 })).toBe(
    'Кино: вес 1.0 → 1.4, сложность средняя',
  )
})

const reason: PickReason = { topicId: 'cinema', weight: 3, chance: 0.75, level: 2, questionLevel: 2, kind: 'fresh' }
const base = 'Тема «Кино» выпала с шансом 75 % (вес 3.0). Сложность: средняя.'

test('explains why a question was picked', () => {
  expect(describeReason(reason)).toBe(base)
})

test('mentions a neighbouring level', () => {
  expect(describeReason({ ...reason, kind: 'near-level', questionLevel: 1 })).toBe(
    'Тема «Кино» выпала с шансом 75 % (вес 3.0). Сложность: низкая. Новых вопросов уровня «средняя» не осталось, взят соседний.',
  )
})

test('mentions a repeated question', () => {
  expect(describeReason({ ...reason, kind: 'repeat' })).toBe(`${base} Все вопросы темы уже были, повторяем давний.`)
})
