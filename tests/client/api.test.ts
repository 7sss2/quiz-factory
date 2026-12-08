// @vitest-environment jsdom
import { api, ApiError } from '../../src/api'

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

test('sends the profile header and the body', async () => {
  const fetchMock = vi.fn().mockResolvedValue(reply(201, { id: 'q' }))
  vi.stubGlobal('fetch', fetchMock)
  await api.start(['cinema'], 5)
  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('/api/quizzes')
  expect(init.headers['X-Profile-Id']).toMatch(/^[0-9a-f-]{36}$/)
  expect(JSON.parse(init.body)).toEqual({ topics: ['cinema'], length: 5 })
})

test('turns an error body into ApiError', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(reply(404, { error: { code: 'QUIZ_NOT_FOUND', message: 'Нет' } })))
  await expect(api.profile()).rejects.toMatchObject({ status: 404, code: 'QUIZ_NOT_FOUND', message: 'Нет' })
})

test('reports a network failure as NETWORK', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('failed')))
  await expect(api.profile()).rejects.toMatchObject({ status: 0, code: 'NETWORK' })
})

test('reports a non-json reply as an error', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 502 })))
  await expect(api.profile()).rejects.toBeInstanceOf(ApiError)
})
