import type { Level, PickReason, Question, TopicId, TopicState } from '../shared/types'
import { initialState } from './adaptation'

interface PickArgs {
  bank: Question[]
  states: TopicState[]
  topics: TopicId[]
  /** Questions already asked in the current quiz. */
  usedIds: ReadonlySet<string>
  /** Question id -> order number of the last time this profile saw it. */
  lastShown: ReadonlyMap<string, number>
  random: () => number
}

const oneOf = <T>(items: T[], random: () => number): T => items[Math.floor(random() * items.length)]

function pickByWeight(states: TopicState[], random: () => number): TopicState {
  let rest = random() * states.reduce((sum, s) => sum + s.weight, 0)
  return states.find((s) => (rest -= s.weight) < 0) ?? states[states.length - 1]
}

function pickWithinTopic(candidates: Question[], level: Level, args: PickArgs) {
  const unseen = candidates.filter((q) => !args.lastShown.has(q.id))
  if (unseen.length > 0) {
    // Nearest level first; on a tie the easier one.
    const distance = (q: Question) => Math.abs(q.level - level) * 2 + (q.level > level ? 1 : 0)
    const best = Math.min(...unseen.map(distance))
    const question = oneOf(unseen.filter((q) => distance(q) === best), args.random)
    const kind: PickReason['kind'] = question.level === level ? 'fresh' : 'near-level'
    return { question, kind }
  }
  const oldest = [...candidates].sort((a, b) => args.lastShown.get(a.id)! - args.lastShown.get(b.id)!)[0]
  return { question: oldest, kind: 'repeat' as const }
}

/** Topic is drawn by weight, then the question inside it by level and freshness. */
export function pickQuestion(args: PickArgs): { question: Question; reason: PickReason } {
  const available = args.bank.filter((q) => !args.usedIds.has(q.id))
  const states = args.topics
    .filter((topic) => available.some((q) => q.topicId === topic))
    .map((topic) => args.states.find((s) => s.topicId === topic) ?? initialState(topic))
  if (states.length === 0) throw new Error('No questions left for the selected topics')

  const state = pickByWeight(states, args.random)
  const totalWeight = states.reduce((sum, s) => sum + s.weight, 0)
  const candidates = available.filter((q) => q.topicId === state.topicId)
  const { question, kind } = pickWithinTopic(candidates, state.level, args)

  return {
    question,
    reason: {
      topicId: state.topicId,
      weight: state.weight,
      chance: state.weight / totalWeight,
      level: state.level,
      questionLevel: question.level,
      kind,
    },
  }
}
