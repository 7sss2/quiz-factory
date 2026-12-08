import type { Change, Level, TopicId, TopicState } from '../shared/types'

export const RULES = {
  startWeight: 1,
  startLevel: 2 as Level,
  wrongWeightStep: 0.4,
  rightWeightStep: -0.2,
  minWeight: 0.4,
  maxWeight: 3,
  streakToChangeLevel: 2,
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function initialState(topicId: TopicId): TopicState {
  return {
    topicId,
    weight: RULES.startWeight,
    level: RULES.startLevel,
    correctStreak: 0,
    wrongStreak: 0,
    answered: 0,
    correct: 0,
  }
}

/** Pure rule: returns the next state of a topic and a record of what changed. */
export function applyAnswer(state: TopicState, wasCorrect: boolean, at: string) {
  const step = wasCorrect ? RULES.rightWeightStep : RULES.wrongWeightStep
  // Rounded to one decimal so that 0.8 - 0.2 is stored as 0.6, not 0.6000000000000001.
  const weight = Math.round(clamp(state.weight + step, RULES.minWeight, RULES.maxWeight) * 10) / 10

  const streak = (wasCorrect ? state.correctStreak : state.wrongStreak) + 1
  const streakComplete = streak >= RULES.streakToChangeLevel
  const direction = streakComplete ? (wasCorrect ? 1 : -1) : 0
  const level = clamp(state.level + direction, 1, 3) as Level
  const keptStreak = streakComplete ? 0 : streak

  const next: TopicState = {
    ...state,
    weight,
    level,
    correctStreak: wasCorrect ? keptStreak : 0,
    wrongStreak: wasCorrect ? 0 : keptStreak,
    answered: state.answered + 1,
    correct: state.correct + (wasCorrect ? 1 : 0),
  }
  const change: Change = {
    topicId: state.topicId,
    at,
    wasCorrect,
    weightBefore: state.weight,
    weightAfter: weight,
    levelBefore: state.level,
    levelAfter: level,
    streak,
  }
  return { state: next, change }
}
