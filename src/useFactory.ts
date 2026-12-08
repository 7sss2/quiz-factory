import { useCallback, useEffect, useRef, useState } from 'react'
import type { AnswerResult, Profile, QuizView, TopicId } from '../shared/types'
import { api, ApiError } from './api'
import { topicTitle } from './text'

export type Screen = 'factory' | 'quiz' | 'result' | 'adaptation'

export interface Answered {
  choice: number
  result: AnswerResult
}

/** All app state and actions. Screens only render it. */
export function useFactory() {
  const [screen, setScreen] = useState<Screen>('factory')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [quiz, setQuiz] = useState<QuizView | null>(null)
  const [answered, setAnswered] = useState<Answered | null>(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null)
  const [busy, setBusy] = useState(false)
  // A ref, not state: it must block a double click before React re-renders.
  const inFlight = useRef(false)

  const run = useCallback(async function run(action: () => Promise<void>): Promise<void> {
    if (inFlight.current) return
    inFlight.current = true
    setBusy(true)
    setError(null)

    // The quiz changed elsewhere (another tab): take the server's version.
    const resync = async (conflict: ApiError) => {
      const [fresh, { quiz: current }] = await Promise.all([api.profile(), api.current()])
      setProfile(fresh)
      setQuiz(current)
      setAnswered(null)
      setScreen(current && !current.finished && conflict.code === 'ALREADY_ANSWERED' ? 'quiz' : 'factory')
      setStatus(conflict.message)
    }
    const fail = (cause: unknown, retry: () => Promise<void>) => {
      const message = cause instanceof ApiError ? cause.message : 'Что-то пошло не так.'
      setError({ message, retry: () => void run(retry) })
    }

    try {
      await action()
    } catch (cause) {
      if (cause instanceof ApiError && (cause.code === 'QUIZ_NOT_FOUND' || cause.code === 'ALREADY_ANSWERED')) {
        // Recovery can fail too; its retry must not repeat the original action.
        await resync(cause).catch((again) => fail(again, () => resync(cause)))
      } else {
        fail(cause, action)
      }
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }, [])

  const load = useCallback(
    () =>
      run(async () => {
        const [loaded, { quiz: current }] = await Promise.all([api.profile(), api.current()])
        setProfile(loaded)
        if (current && !current.finished) {
          setQuiz(current)
          setScreen('quiz')
          setStatus('Продолжаем незаконченную викторину.')
        }
      }),
    [run],
  )

  useEffect(() => {
    void load()
  }, [load])

  const start = (topics: TopicId[], length: number) =>
    run(async () => {
      const created = await api.start(topics, length)
      setQuiz(created)
      setAnswered(null)
      setScreen('quiz')
      setStatus(`Викторина собрана: ${length} вопросов. Темы: ${topics.map(topicTitle).join(', ')}.`)
    })

  const answer = (choice: number) =>
    run(async () => {
      if (!quiz?.question || answered) return
      const result = await api.answer(quiz.id, quiz.question.id, choice)
      setAnswered({ choice, result })
      setStatus('')
      setProfile(result.profile)
    })

  const next = () => {
    if (!answered) return
    setQuiz(answered.result.quiz)
    setAnswered(null)
    setStatus('')
    setError(null)
    if (answered.result.quiz.finished) setScreen('result')
  }

  const reset = () =>
    run(async () => {
      setProfile(await api.reset())
      setQuiz(null)
      setAnswered(null)
      setStatus('Адаптация сброшена: все темы снова с весом 1.0 и средней сложностью.')
    })

  const open = (target: Screen) => {
    setStatus('')
    // A retry button must not outlive its screen: it would act unseen. Without a profile it is the only way out.
    if (profile) setError(null)
    setScreen(target)
  }

  return { screen, profile, quiz, answered, status, error, busy, start, answer, next, reset, open }
}
