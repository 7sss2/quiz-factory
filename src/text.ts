import { TOPICS, type Change, type Level, type PickReason, type TopicId } from '../shared/types'

export const LEVEL_NAMES: Record<Level, string> = { 1: 'низкая', 2: 'средняя', 3: 'высокая' }

export const topicTitle = (id: TopicId): string => TOPICS.find((t) => t.id === id)!.title

export const formatWeight = (weight: number): string => weight.toFixed(1)

export function describeChange(change: Change): string {
  const weight = `вес ${formatWeight(change.weightBefore)} → ${formatWeight(change.weightAfter)}`
  const head = `${topicTitle(change.topicId)}: ${weight}`
  if (change.levelBefore === change.levelAfter) return `${head}, сложность ${LEVEL_NAMES[change.levelAfter]}`
  const cause = change.wasCorrect ? `${change.streak} верных подряд` : `${change.streak} ошибки подряд`
  return `${head}, сложность ${LEVEL_NAMES[change.levelBefore]} → ${LEVEL_NAMES[change.levelAfter]} (${cause})`
}

export function describeReason(reason: PickReason): string {
  const base =
    `Тема «${topicTitle(reason.topicId)}» выпала с шансом ${Math.round(reason.chance * 100)} % ` +
    `(вес ${formatWeight(reason.weight)}). Сложность: ${LEVEL_NAMES[reason.questionLevel]}.`
  if (reason.kind === 'near-level') {
    return `${base} Новых вопросов уровня «${LEVEL_NAMES[reason.level]}» не осталось, взят соседний.`
  }
  if (reason.kind === 'repeat') return `${base} Все вопросы темы уже были, повторяем давний.`
  return base
}
