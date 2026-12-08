const KEY = 'quiz-factory.profile'
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

let memoryId: string | undefined

// crypto.randomUUID exists only in secure contexts (https or localhost), getRandomValues works everywhere.
function uuidV4(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** Anonymous profile id, kept in localStorage. It is not authentication. */
export function getProfileId(storage?: Storage): string {
  try {
    const store = storage ?? window.localStorage
    const saved = store.getItem(KEY)
    if (saved && V4.test(saved)) return saved
    const id = uuidV4()
    store.setItem(KEY, id)
    return id
  } catch {
    // Storage is blocked: the profile lives until the page is closed.
    return (memoryId ??= uuidV4())
  }
}
