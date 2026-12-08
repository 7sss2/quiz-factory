import type { AnswerResult, Profile, QuizView, TopicId } from '../shared/types'
import { getProfileId } from './profileId'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers: { 'X-Profile-Id': getProfileId(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'NETWORK', 'Нет связи с сервером.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    const message = data?.error?.message ?? 'Сервер ответил непонятно. Повторите попытку.'
    throw new ApiError(response.status, data?.error?.code ?? 'UNKNOWN', message)
  }
  return data as T
}

export const api = {
  profile: () => call<Profile>('GET', '/api/profile'),
  reset: () => call<Profile>('DELETE', '/api/profile'),
  current: () => call<{ quiz: QuizView | null }>('GET', '/api/quizzes/current'),
  start: (topics: TopicId[], length: number) => call<QuizView>('POST', '/api/quizzes', { topics, length }),
  answer: (quizId: string, questionId: string, optionIndex: number) =>
    call<AnswerResult>('POST', `/api/quizzes/${encodeURIComponent(quizId)}/answers`, { questionId, optionIndex }),
}
