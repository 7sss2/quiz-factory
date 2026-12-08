import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TOPICS, type Question, type TopicId } from '../shared/types'

const OPTION_COUNT = 4

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== ''

function parseQuestion(raw: unknown, topicId: TopicId): Question {
  const fail = (reason: string): never => {
    const id = (raw as { id?: unknown } | null)?.id ?? 'without id'
    throw new Error(`${topicId}.json, question ${String(id)}: ${reason}`)
  }
  if (typeof raw !== 'object' || raw === null) return fail('is not an object')
  const { id, level, text, options, correctIndex, explanation } = raw as Record<string, unknown>
  if (!isText(id) || !isText(text) || !isText(explanation)) return fail('id, text and explanation are required')
  if (level !== 1 && level !== 2 && level !== 3) return fail('level must be 1, 2 or 3')
  if (!Array.isArray(options) || options.length !== OPTION_COUNT || !options.every(isText)) {
    return fail('needs exactly 4 non-empty options')
  }
  if (new Set(options).size !== OPTION_COUNT) return fail('options must differ')
  if (!Number.isInteger(correctIndex) || (correctIndex as number) < 0 || (correctIndex as number) >= OPTION_COUNT) {
    return fail('correctIndex must be 0..3')
  }
  return { id, topicId, level, text, options, correctIndex: correctIndex as number, explanation }
}

/** Reads one <topic>.json per topic and fails fast on any broken entry. */
export function loadBank(dir: string): Question[] {
  const seen = new Set<string>()
  return TOPICS.flatMap(({ id: topicId }) => {
    const items: unknown = JSON.parse(readFileSync(join(dir, `${topicId}.json`), 'utf8'))
    if (!Array.isArray(items)) throw new Error(`${topicId}.json: expected an array`)
    return items.map((raw) => {
      const question = parseQuestion(raw, topicId)
      if (seen.has(question.id)) throw new Error(`${topicId}.json: duplicate id ${question.id}`)
      seen.add(question.id)
      return question
    })
  })
}
