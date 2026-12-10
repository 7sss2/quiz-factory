import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import request from 'supertest'
import { createApp } from '../../server/app'
import { loadBank } from '../../server/questionBank'
import { createQuizService } from '../../server/quizService'
import { createStore } from '../../server/store'
import type { AnswerResult, QuizView } from '../../shared/types'

const P = '11111111-1111-4111-8111-111111111111'
const OTHER = '22222222-2222-4222-8222-222222222222'
const bank = loadBank('data/questions')
const answerOf = (id: string) => bank.find((q) => q.id === id)!.correctIndex

function setup() {
  const store = createStore(':memory:')
  const service = createQuizService({ store, bank, random: () => 0, now: () => new Date(0) })
  const app = createApp(service)
  const as = (profile: string) => ({
    get: (url: string) => request(app).get(url).set('X-Profile-Id', profile),
    post: (url: string) => request(app).post(url).set('X-Profile-Id', profile),
    delete: (url: string) => request(app).delete(url).set('X-Profile-Id', profile),
  })
  const me = as(P)
  const start = async (body: object = { topics: ['cinema'], length: 5 }) =>
    (await me.post('/api/quizzes').send(body).expect(201)).body as QuizView
  const answer = (quiz: QuizView, right: boolean, who = me) => {
    const correct = answerOf(quiz.question!.id)
    return who
      .post(`/api/quizzes/${quiz.id}/answers`)
      .send({ questionId: quiz.question!.id, optionIndex: right ? correct : (correct + 1) % 4 })
  }
  return { app, store, me, other: as(OTHER), start, answer }
}

test('lists topics', async () => {
  const { me } = setup()
  const response = await me.get('/api/topics').expect(200)
  expect(response.body).toHaveLength(6)
})

test('creates a quiz without revealing the answer', async () => {
  const { start } = setup()
  const quiz = await start()
  expect(quiz).toMatchObject({ position: 1, length: 5, score: 0, finished: false })
  expect(quiz.question).not.toHaveProperty('correctIndex')
  expect(quiz.question).not.toHaveProperty('explanation')
  expect(quiz.reason).toMatchObject({ topicId: 'cinema', level: 2, chance: 1 })
})

test('a wrong answer raises the topic weight and records the change', async () => {
  const { me, start, answer } = setup()
  const quiz = await start()
  const result = (await answer(quiz, false).expect(200)).body as AnswerResult
  expect(result.correct).toBe(false)
  expect(result.correctIndex).toBe(answerOf(quiz.question!.id))
  expect(result.explanation).not.toBe('')
  expect(result.change).toMatchObject({ weightBefore: 1, weightAfter: 1.4 })
  expect(result.quiz).toMatchObject({ position: 2, score: 0 })

  const profile = (await me.get('/api/profile').expect(200)).body
  expect(profile.topics[0]).toMatchObject({ topicId: 'cinema', weight: 1.4, answered: 1 })
  expect(profile.journal).toEqual([result.change])
  expect(result.profile).toEqual(profile)
})

test('plays a whole quiz with no repeated questions', async () => {
  const { me, start, answer } = setup()
  let quiz = await start({ topics: ['cinema'], length: 15 })
  const ids: string[] = []
  while (!quiz.finished) {
    ids.push(quiz.question!.id)
    quiz = (await answer(quiz, true).expect(200)).body.quiz
  }
  expect(new Set(ids).size).toBe(15)
  expect(quiz).toMatchObject({ score: 15, question: null, reason: null, position: 15 })
  expect(quiz.changes).toHaveLength(15)
  expect((await me.get('/api/quizzes/current')).body.quiz.finished).toBe(true)
})

test('returns the same question after a reload', async () => {
  const { me, start } = setup()
  expect((await me.get('/api/quizzes/current').expect(200)).body).toEqual({ quiz: null })
  const quiz = await start()
  expect((await me.get('/api/quizzes/current')).body.quiz).toEqual(quiz)
})

test('rejects a second answer to the same question', async () => {
  const { me, start, answer } = setup()
  const quiz = await start()
  await answer(quiz, false).expect(200)
  const second = await answer(quiz, false).expect(409)
  expect(second.body.error.code).toBe('ALREADY_ANSWERED')
  expect((await me.get('/api/profile')).body.topics[0].weight).toBe(1.4)
})

test('reset restores defaults and drops the quiz', async () => {
  const { me, start, answer } = setup()
  const quiz = await start()
  const next = (await answer(quiz, false)).body.quiz as QuizView
  const profile = (await me.delete('/api/profile').expect(200)).body
  expect(profile.topics[0].weight).toBe(1)
  expect(profile.journal).toEqual([])
  await answer(next, true).expect(404)
})

test('a new quiz replaces the previous one', async () => {
  const { start, answer } = setup()
  const first = await start()
  await start()
  await answer(first, true).expect(404)
})

test('does not expose another profile quiz', async () => {
  const { other, start, answer } = setup()
  const quiz = await start()
  await answer(quiz, true, other).expect(404)
})

test.each([
  ['no topics', { topics: [], length: 5 }],
  ['an unknown topic', { topics: ['cooking'], length: 5 }],
  ['topics that are not a list', { topics: 'cinema', length: 5 }],
  ['an unsupported length', { topics: ['cinema'], length: 7 }],
])('rejects %s', async (_name, body) => {
  const { me } = setup()
  const response = await me.post('/api/quizzes').send(body).expect(400)
  expect(response.body.error.code).toBe('BAD_REQUEST')
})

test.each([[4], [-1], [1.5], ['1'], [undefined]])('rejects optionIndex %s', async (optionIndex) => {
  const { me, start } = setup()
  const quiz = await start()
  await me.post(`/api/quizzes/${quiz.id}/answers`).send({ questionId: quiz.question!.id, optionIndex }).expect(400)
})

test('requires a well formed profile id', async () => {
  const { app } = setup()
  await request(app).get('/api/profile').expect(400)
  await request(app).get('/api/profile').set('X-Profile-Id', 'abc').expect(400)
})

test('rejects broken json with 400', async () => {
  const { me } = setup()
  await me.post('/api/quizzes').set('Content-Type', 'application/json').send('{oops').expect(400)
})

test('answers unknown api routes with a json 404', async () => {
  const { me } = setup()
  const response = await me.get('/api/nope').expect(404)
  expect(response.body.error.code).toBe('NOT_FOUND')
})

test('hides internal error details', async () => {
  const service = { getProfile: () => { throw new Error('secret detail') } }
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
  const app = createApp(service as never)
  const response = await request(app).get('/api/profile').set('X-Profile-Id', P).expect(500)
  expect(JSON.stringify(response.body)).not.toContain('secret')
  expect(spy).toHaveBeenCalled()
  spy.mockRestore()
})

test('serves the built client and falls back to index.html', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dist-'))
  writeFileSync(join(dir, 'index.html'), '<h1>client</h1>')
  const app = createApp(createQuizService({ store: createStore(':memory:'), bank }), { staticDir: dir })
  expect((await request(app).get('/anything').expect(200)).text).toContain('client')
})

test('drops a saved quiz whose question is no longer in the bank', async () => {
  const { me, store, start } = setup()
  await start()
  store.saveQuiz(P, { ...store.getQuiz(P)!, currentId: 'removed-from-bank' })
  expect((await me.get('/api/quizzes/current').expect(200)).body).toEqual({ quiz: null })
})

test('does not leak internals for a malformed url outside the api', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dist-'))
  writeFileSync(join(dir, 'index.html'), '<h1>client</h1>')
  const app = createApp(createQuizService({ store: createStore(':memory:'), bank }), { staticDir: dir })
  const response = await request(app).get('/%E0%A4%A').expect(400)
  expect(response.text).not.toContain('node_modules')
  expect(response.body.error.code).toBe('BAD_REQUEST')
})

test('sends security headers', async () => {
  const { me } = setup()
  const { headers } = await me.get('/api/topics')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['content-security-policy']).toContain("default-src 'self'")
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['referrer-policy']).toBe('no-referrer')
})
