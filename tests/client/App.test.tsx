// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { initialState } from '../../server/adaptation'
import { App } from '../../src/App'
import { TOPICS, type AnswerResult, type Change, type Profile, type QuizView } from '../../shared/types'

const profile: Profile = { topics: TOPICS.map((t) => initialState(t.id)), journal: [] }
const change: Change = {
  topicId: 'cinema', at: '2026-01-01T10:00:00.000Z', wasCorrect: false,
  weightBefore: 1, weightAfter: 1.4, levelBefore: 2, levelAfter: 2, streak: 1,
}
const quiz: QuizView = {
  id: 'q1', topics: ['cinema'], length: 2, position: 1, score: 0, finished: false, changes: [],
  question: { id: 'a', topicId: 'cinema', level: 2, text: 'Первый вопрос?', options: ['Альфа', 'Бета', 'Гамма', 'Дельта'] },
  reason: { topicId: 'cinema', weight: 1, chance: 1, level: 2, questionLevel: 2, kind: 'fresh' },
}
const second: QuizView = {
  ...quiz, position: 2, changes: [change],
  question: { ...quiz.question!, id: 'b', text: 'Второй вопрос?' },
}
const finished: QuizView = { ...second, finished: true, question: null, reason: null, score: 1, changes: [change, change] }
const result = (next: QuizView): AnswerResult => ({
  correct: false, correctIndex: 1, explanation: 'Потому что бета.', change, quiz: next,
  profile: { topics: profile.topics.map((t) => (t.topicId === 'cinema' ? { ...t, weight: 1.4 } : t)), journal: [change] },
})

type Reply = { status?: number; body: unknown } | 'offline'
type Routes = Record<string, Reply | Reply[]>

const defaults: Routes = {
  'GET /api/profile': { body: profile },
  'GET /api/quizzes/current': { body: { quiz: null } },
  'POST /api/quizzes': { status: 201, body: quiz },
  'POST /api/quizzes/q1/answers': [{ body: result(second) }, { body: result(finished) }],
  'DELETE /api/profile': { body: profile },
}

let calls: string[] = []

function serve(over: Routes = {}) {
  const routes = structuredClone({ ...defaults, ...over })
  calls = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const key = `${init.method} ${url}`
    calls.push(key)
    const entry = routes[key]
    const reply = Array.isArray(entry) ? (entry.length > 1 ? entry.shift()! : entry[0]) : entry
    if (reply === 'offline') throw new TypeError('offline')
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 })
  })
}

const user = userEvent.setup()
const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))

async function buildQuiz() {
  render(<App />)
  await user.click(await screen.findByRole('checkbox', { name: /Кино/ }))
  await click('Собрать викторину')
  await screen.findByText('Первый вопрос?')
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('cannot build a quiz without a topic', async () => {
  serve()
  render(<App />)
  expect(await screen.findByRole('button', { name: 'Собрать викторину' })).toHaveProperty('disabled', true)
  expect(screen.getByText('Отметьте хотя бы одну тему.')).toBeTruthy()
})

test('says the quiz was built and why the question was picked', async () => {
  serve()
  await buildQuiz()
  expect(screen.getByRole('status').textContent).toContain('Викторина собрана')
  expect(screen.getByText(/выпала с шансом 100 %/)).toBeTruthy()
})

test('shows the outcome and what changed after answering', async () => {
  serve()
  await buildQuiz()
  await click(/Альфа/)
  expect(await screen.findByRole('heading', { name: 'Неверно' })).toBeTruthy()
  expect(screen.getByText('Потому что бета.')).toBeTruthy()
  expect(screen.getByText('Кино: вес 1.0 → 1.4, сложность средняя')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Бета/ }).textContent).toContain('Верный ответ')
  expect(screen.getByRole('button', { name: /Альфа/ }).textContent).toContain('Ваш ответ')
  expect(screen.getByText('Первый вопрос?')).toBeTruthy()
})

test('ignores a second click while the answer is being sent', async () => {
  serve()
  await buildQuiz()
  await user.dblClick(screen.getByRole('button', { name: /Альфа/ }))
  await screen.findByRole('heading', { name: 'Неверно' })
  expect(calls.filter((c) => c.endsWith('/answers'))).toHaveLength(1)
})

test('walks to the result screen after the last question', async () => {
  serve()
  await buildQuiz()
  await click(/Альфа/)
  await click('Следующий вопрос')
  await screen.findByText('Второй вопрос?')
  await click(/Альфа/)
  await click('Посмотреть итог')
  expect(await screen.findByRole('heading', { name: '1 из 2' })).toBeTruthy()
  expect(screen.getByText(/вес 1.0 → 1.4/)).toBeTruthy()
})

test('resumes an unfinished quiz on load', async () => {
  serve({ 'GET /api/quizzes/current': { body: { quiz: second } } })
  render(<App />)
  expect(await screen.findByText('Второй вопрос?')).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('Продолжаем')
})

test('returns to the factory with a message when the quiz was reset elsewhere', async () => {
  const gone = { status: 404, body: { error: { code: 'QUIZ_NOT_FOUND', message: 'Викторина не найдена.' } } }
  serve({ 'POST /api/quizzes/q1/answers': gone })
  await buildQuiz()
  await click(/Альфа/)
  expect(await screen.findByRole('button', { name: 'Собрать викторину' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('Викторина не найдена.')
})

test('offers a retry when the server is unreachable', async () => {
  serve({ 'GET /api/profile': ['offline', { body: profile }] })
  render(<App />)
  expect((await screen.findByRole('alert')).textContent).toContain('Нет связи с сервером.')
  await click('Повторить')
  expect(await screen.findByRole('checkbox', { name: /Кино/ })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

test('shows saved parameters and the journal', async () => {
  const learned: Profile = {
    topics: profile.topics.map((t) => (t.topicId === 'cinema' ? { ...t, weight: 1.4, answered: 1 } : t)),
    journal: [change],
  }
  serve({ 'GET /api/profile': { body: learned } })
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Адаптация' }))
  expect(screen.getByText('Кино: вес 1.0 → 1.4, сложность средняя')).toBeTruthy()
  expect(screen.getByRole('row', { name: /Кино/ }).textContent).toContain('1.4')
})

test('resets adaptation only after confirmation and says it did', async () => {
  serve()
  render(<App />)
  await user.click(await screen.findByRole('button', { name: 'Адаптация' }))
  await click('Сбросить адаптацию')
  expect(calls).not.toContain('DELETE /api/profile')
  await click('Отмена')
  await click('Сбросить адаптацию')
  await click('Да, сбросить')
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Адаптация сброшена'))
  expect(calls).toContain('DELETE /api/profile')
})

test('brings the outcome into view after answering', async () => {
  const scrolled = vi.fn()
  Element.prototype.scrollIntoView = scrolled
  serve()
  await buildQuiz()
  await click(/Альфа/)
  await screen.findByRole('heading', { name: 'Неверно' })
  expect(scrolled).toHaveBeenCalledWith({ block: 'nearest' })
})

const gone = { status: 404, body: { error: { code: 'QUIZ_NOT_FOUND', message: 'Викторина не найдена.' } } }

test('takes the updated parameters from the answer itself', async () => {
  serve()
  await buildQuiz()
  await click(/Альфа/)
  await screen.findByRole('heading', { name: 'Неверно' })
  expect(calls.filter((c) => c === 'GET /api/profile')).toHaveLength(1)
  await click('Адаптация')
  expect(screen.getByRole('row', { name: /Кино/ }).textContent).toContain('1.4')
})

test('keeps offering a retry when the server dies while recovering a lost quiz', async () => {
  serve({ 'POST /api/quizzes/q1/answers': gone, 'GET /api/profile': [{ body: profile }, 'offline', { body: profile }] })
  await buildQuiz()
  await click(/Альфа/)
  expect((await screen.findByRole('alert')).textContent).toContain('Нет связи с сервером.')
  await click('Повторить')
  expect(await screen.findByRole('button', { name: 'Собрать викторину' })).toBeTruthy()
  expect(screen.getByRole('status').textContent).toContain('Викторина не найдена.')
  expect(calls.filter((c) => c.endsWith('/answers'))).toHaveLength(1)
})

test('does not carry an old error to another screen', async () => {
  serve({ 'POST /api/quizzes/q1/answers': 'offline' })
  await buildQuiz()
  await click(/Альфа/)
  await screen.findByRole('alert')
  await click('Адаптация')
  expect(screen.queryByRole('alert')).toBeNull()
})
