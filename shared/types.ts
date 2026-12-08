export const TOPICS = [
  { id: 'cinema', title: 'Кино' },
  { id: 'music', title: 'Музыка' },
  { id: 'history', title: 'История' },
  { id: 'science', title: 'Наука' },
  { id: 'geography', title: 'География' },
  { id: 'technology', title: 'Технологии' },
] as const

export type TopicId = (typeof TOPICS)[number]['id']
export type Level = 1 | 2 | 3
export const LENGTHS = [5, 10, 15] as const

export interface TopicState {
  topicId: TopicId
  weight: number
  level: Level
  correctStreak: number
  wrongStreak: number
  answered: number
  correct: number
}

export interface Change {
  topicId: TopicId
  at: string
  wasCorrect: boolean
  weightBefore: number
  weightAfter: number
  levelBefore: Level
  levelAfter: Level
  /** Length of the current run of same-outcome answers, including this one. */
  streak: number
}

export interface Profile {
  topics: TopicState[]
  journal: Change[]
}

export interface PickReason {
  topicId: TopicId
  weight: number
  chance: number
  level: Level
  questionLevel: Level
  kind: 'fresh' | 'near-level' | 'repeat'
}

export interface PublicQuestion {
  id: string
  topicId: TopicId
  level: Level
  text: string
  options: string[]
}

export interface Question extends PublicQuestion {
  correctIndex: number
  explanation: string
}

export interface QuizView {
  id: string
  topics: TopicId[]
  length: number
  position: number
  score: number
  finished: boolean
  question: PublicQuestion | null
  reason: PickReason | null
  changes: Change[]
}

export interface AnswerResult {
  correct: boolean
  correctIndex: number
  explanation: string
  change: Change
  quiz: QuizView
  /** Parameters after this answer, so the client needs no second request. */
  profile: Profile
}
