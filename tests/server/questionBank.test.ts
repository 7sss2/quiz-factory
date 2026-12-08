import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadBank } from '../../server/questionBank'
import { TOPICS } from '../../shared/types'

const valid = {
  id: 'cinema-1',
  level: 1,
  text: 'Question?',
  options: ['a', 'b', 'c', 'd'],
  correctIndex: 0,
  explanation: 'Because.',
}

function write(cinema: unknown): string {
  const dir = mkdtempSync(join(tmpdir(), 'bank-'))
  for (const { id } of TOPICS) {
    writeFileSync(join(dir, `${id}.json`), JSON.stringify(id === 'cinema' ? cinema : []))
  }
  return dir
}

test('loads questions and takes topic from the file name', () => {
  expect(loadBank(write([valid]))[0]).toMatchObject({ id: 'cinema-1', topicId: 'cinema', level: 1 })
})

test.each([
  ['a duplicate id', [valid, valid]],
  ['three options', [{ ...valid, options: ['a', 'b', 'c'] }]],
  ['repeated options', [{ ...valid, options: ['a', 'a', 'b', 'c'] }]],
  ['correctIndex out of range', [{ ...valid, correctIndex: 4 }]],
  ['an unknown level', [{ ...valid, level: 4 }]],
  ['empty text', [{ ...valid, text: '' }]],
  ['an empty explanation', [{ ...valid, explanation: ' ' }]],
  ['a non-object entry', [null]],
  ['a non-array file', { not: 'an array' }],
])('rejects %s', (_name, items) => {
  expect(() => loadBank(write(items))).toThrow(/cinema/)
})
