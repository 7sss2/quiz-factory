import { join, resolve } from 'node:path'
import express, { type ErrorRequestHandler, type Request } from 'express'
import { rateLimit } from 'express-rate-limit'
import { LENGTHS, TOPICS, type TopicId } from '../shared/types'
import { ServiceError, type QuizService } from './quizService'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const TOPIC_IDS: readonly string[] = TOPICS.map((t) => t.id)
const REQUESTS_PER_MINUTE = 300

// The built client loads only its own files; data: is for the inline favicon and the small fonts Vite inlines.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; font-src 'self' data:; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
}

const badRequest = (message: string) => new ServiceError(400, 'BAD_REQUEST', message)

function profileId(req: Request): string {
  const id = req.get('X-Profile-Id') ?? ''
  if (!UUID.test(id)) throw badRequest('Некорректный идентификатор профиля.')
  return id.toLowerCase()
}

function quizRequest(body: unknown): { topics: TopicId[]; length: number } {
  const { topics, length } = (body ?? {}) as { topics?: unknown; length?: unknown }
  if (!Array.isArray(topics) || topics.length === 0 || !topics.every((t) => TOPIC_IDS.includes(t))) {
    throw badRequest('Выберите хотя бы одну тему из списка.')
  }
  if (!LENGTHS.some((allowed) => allowed === length)) throw badRequest('Длина викторины: 5, 10 или 15.')
  return { topics: [...new Set(topics as TopicId[])], length: length as number }
}

function answerRequest(body: unknown): { questionId: string; optionIndex: number } {
  const { questionId, optionIndex } = (body ?? {}) as { questionId?: unknown; optionIndex?: unknown }
  if (typeof questionId !== 'string') throw badRequest('Не указан вопрос.')
  if (!Number.isInteger(optionIndex) || (optionIndex as number) < 0 || (optionIndex as number) > 3) {
    throw badRequest('Номер варианта должен быть от 0 до 3.')
  }
  return { questionId, optionIndex: optionIndex as number }
}

const handleError: ErrorRequestHandler = (error, _req, res, _next) => {
  if (error instanceof ServiceError) {
    res.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }
  // Errors raised by express.json() carry their own 4xx status.
  if (error?.status >= 400 && error.status < 500) {
    res.status(error.status).json({ error: { code: 'BAD_REQUEST', message: 'Некорректный запрос.' } })
    return
  }
  console.error(error)
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Что-то сломалось на сервере. Повторите попытку.' } })
}

export function createApp(service: QuizService, { staticDir }: { staticDir?: string } = {}) {
  const app = express()
  app.disable('x-powered-by')
  app.use((_req, res, next) => {
    res.set(SECURITY_HEADERS)
    next()
  })

  const api = express.Router()
  api.use(rateLimit({ windowMs: 60_000, limit: REQUESTS_PER_MINUTE, standardHeaders: 'draft-8', legacyHeaders: false }))
  api.use(express.json({ limit: '10kb' }))

  api.get('/topics', (_req, res) => {
    res.json(TOPICS)
  })
  api.get('/profile', (req, res) => {
    res.json(service.getProfile(profileId(req)))
  })
  api.delete('/profile', (req, res) => {
    res.json(service.reset(profileId(req)))
  })
  api.post('/quizzes', (req, res) => {
    const id = profileId(req)
    const { topics, length } = quizRequest(req.body)
    res.status(201).json(service.startQuiz(id, topics, length))
  })
  api.get('/quizzes/current', (req, res) => {
    res.json({ quiz: service.currentQuiz(profileId(req)) })
  })
  api.post('/quizzes/:quizId/answers', (req, res) => {
    const id = profileId(req)
    const { questionId, optionIndex } = answerRequest(req.body)
    res.json(service.answer(id, String(req.params.quizId), questionId, optionIndex))
  })
  api.use(() => {
    throw new ServiceError(404, 'NOT_FOUND', 'Такого адреса в API нет.')
  })
  api.use(handleError)
  app.use('/api', api)

  if (staticDir) {
    const root = resolve(staticDir)
    app.use(express.static(root))
    app.get('/{*path}', (_req, res) => res.sendFile(join(root, 'index.html')))
  }
  // Also for static files: the default Express handler would print a stack trace.
  app.use(handleError)
  return app
}
