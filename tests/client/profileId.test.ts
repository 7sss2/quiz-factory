// @vitest-environment jsdom
import { getProfileId } from '../../src/profileId'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

beforeEach(() => localStorage.clear())

test('creates an id once and reuses it', () => {
  const first = getProfileId()
  expect(first).toMatch(V4)
  expect(getProfileId()).toBe(first)
})

test('replaces a broken stored value', () => {
  localStorage.setItem('quiz-factory.profile', 'garbage')
  const id = getProfileId()
  expect(id).toMatch(V4)
  expect(localStorage.getItem('quiz-factory.profile')).toBe(id)
})

test('keeps one id in memory when storage is blocked', () => {
  const blocked = {
    getItem: () => { throw new Error('blocked') },
    setItem: () => { throw new Error('blocked') },
  } as unknown as Storage
  const first = getProfileId(blocked)
  expect(first).toMatch(V4)
  expect(getProfileId(blocked)).toBe(first)
})
