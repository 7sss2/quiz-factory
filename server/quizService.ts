import { randomUUID } from 'node:crypto'
import type { AnswerResult, Profile, PublicQuestion, Question, QuizView, TopicId } from '../shared/types'
import { applyAnswer } from './adaptation'
import { pickQuestion } from './selection'
import type { QuizRecord, Store } from './store'

export class ServiceError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

interface Deps {
  store: Store
  bank: Question[]
  random?: () => number
  now?: () => Date
}

/** Strips the answer and explanation before a question leaves the server. */
const toPublic = ({ id, topicId, level, text, options }: Question): PublicQuestion => ({ id, topicId, level, text, options })

export function createQuizService({ store, bank, random = Math.random, now = () => new Date() }: Deps) {
  const byId = new Map(bank.map((q) => [q.id, q]))

  const toView = (quiz: QuizRecord): QuizView => {
    const current = quiz.currentId ? byId.get(quiz.currentId) : undefined
    return {
      id: quiz.id,
      topics: quiz.topics,
      length: quiz.length,
      position: quiz.askedIds.length,
      score: quiz.score,
      finished: quiz.currentId === null,
      question: current ? toPublic(current) : null,
      reason: quiz.reason,
      changes: quiz.changes,
    }
  }

  const withNextQuestion = (profileId: string, quiz: QuizRecord): QuizRecord => {
    const { question, reason } = pickQuestion({
      bank,
      states: store.getStates(profileId),
      topics: quiz.topics,
      usedIds: new Set(quiz.askedIds),
      lastShown: store.getLastShown(profileId),
      random,
    })
    store.markShown(profileId, question.id)
    return { ...quiz, askedIds: [...quiz.askedIds, question.id], currentId: question.id, reason }
  }

  const getProfile = (profileId: string): Profile => ({
    topics: store.getStates(profileId),
    journal: store.getJournal(profileId),
  })

  return {
    getProfile,

    reset(profileId: string): Profile {
      store.transaction(() => store.reset(profileId))
      return getProfile(profileId)
    },

    startQuiz(profileId: string, topics: TopicId[], length: number): QuizView {
      return store.transaction(() => {
        const empty = { id: randomUUID(), topics, length, askedIds: [], currentId: null, reason: null, score: 0, changes: [] }
        const quiz = withNextQuestion(profileId, empty)
        store.saveQuiz(profileId, quiz)
        return toView(quiz)
      })
    },

    currentQuiz(profileId: string): QuizView | null {
      const quiz = store.getQuiz(profileId)
      // The question bank may have been edited since the quiz was saved.
      const broken = quiz?.currentId != null && !byId.has(quiz.currentId)
      return quiz && !broken ? toView(quiz) : null
    },

    answer(profileId: string, quizId: string, questionId: string, optionIndex: number): AnswerResult {
      return store.transaction(() => {
        const quiz = store.getQuiz(profileId)
        if (!quiz || quiz.id !== quizId) {
          throw new ServiceError(404, 'QUIZ_NOT_FOUND', 'Викторина не найдена: возможно, прогресс сброшен или собрана новая.')
        }
        const question = byId.get(questionId)
        if (!question || quiz.currentId !== questionId) {
          throw new ServiceError(409, 'ALREADY_ANSWERED', 'Ответ на этот вопрос уже принят.')
        }

        const correct = optionIndex === question.correctIndex
        const state = store.getStates(profileId).find((s) => s.topicId === question.topicId)!
        const { state: nextState, change } = applyAnswer(state, correct, now().toISOString())
        store.saveState(profileId, nextState)
        store.addChange(profileId, change)

        const scored = { ...quiz, score: quiz.score + (correct ? 1 : 0), changes: [...quiz.changes, change] }
        // The next question is picked only now, so this answer already affects it.
        const next =
          scored.askedIds.length >= scored.length
            ? { ...scored, currentId: null, reason: null }
            : withNextQuestion(profileId, scored)
        store.saveQuiz(profileId, next)

        return {
          correct,
          correctIndex: question.correctIndex,
          explanation: question.explanation,
          change,
          quiz: toView(next),
          profile: getProfile(profileId),
        }
      })
    },
  }
}

export type QuizService = ReturnType<typeof createQuizService>
