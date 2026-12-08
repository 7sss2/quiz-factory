import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
// DatabaseSync (not the newer `Database` name) so that Node 22 and 24 work too.
import { DatabaseSync } from 'node:sqlite'
import { TOPICS, type Change, type PickReason, type TopicId, type TopicState } from '../shared/types'
import { initialState } from './adaptation'

export interface QuizRecord {
  id: string
  topics: TopicId[]
  length: number
  askedIds: string[]
  currentId: string | null
  reason: PickReason | null
  score: number
  changes: Change[]
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS topic_state (
    profile_id TEXT NOT NULL, topic_id TEXT NOT NULL, data TEXT NOT NULL,
    PRIMARY KEY (profile_id, topic_id)
  );
  CREATE TABLE IF NOT EXISTS journal (
    id INTEGER PRIMARY KEY AUTOINCREMENT, profile_id TEXT NOT NULL, data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS quiz (profile_id TEXT PRIMARY KEY, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS shown (
    profile_id TEXT NOT NULL, question_id TEXT NOT NULL, seq INTEGER NOT NULL,
    PRIMARY KEY (profile_id, question_id)
  );
`

const parse = <T>(row: unknown): T => JSON.parse((row as { data: string }).data) as T

/** The only module that knows SQL. All values are bound as parameters. */
export function createStore(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(SCHEMA)

  return {
    getStates(profileId: string): TopicState[] {
      const rows = db.prepare('SELECT data FROM topic_state WHERE profile_id = ?').all(profileId)
      const saved = new Map(rows.map((row) => parse<TopicState>(row)).map((s) => [s.topicId, s]))
      return TOPICS.map(({ id }) => saved.get(id) ?? initialState(id))
    },
    saveState(profileId: string, state: TopicState): void {
      db.prepare('INSERT OR REPLACE INTO topic_state (profile_id, topic_id, data) VALUES (?, ?, ?)').run(
        profileId,
        state.topicId,
        JSON.stringify(state),
      )
    },
    addChange(profileId: string, change: Change): void {
      db.prepare('INSERT INTO journal (profile_id, data) VALUES (?, ?)').run(profileId, JSON.stringify(change))
    },
    getJournal(profileId: string, limit = 30): Change[] {
      return db
        .prepare('SELECT data FROM journal WHERE profile_id = ? ORDER BY id DESC LIMIT ?')
        .all(profileId, limit)
        .map((row) => parse<Change>(row))
    },
    getQuiz(profileId: string): QuizRecord | null {
      const row = db.prepare('SELECT data FROM quiz WHERE profile_id = ?').get(profileId)
      return row ? parse<QuizRecord>(row) : null
    },
    saveQuiz(profileId: string, quiz: QuizRecord): void {
      db.prepare('INSERT OR REPLACE INTO quiz (profile_id, data) VALUES (?, ?)').run(profileId, JSON.stringify(quiz))
    },
    getLastShown(profileId: string): Map<string, number> {
      const rows = db.prepare('SELECT question_id, seq FROM shown WHERE profile_id = ?').all(profileId)
      return new Map(rows.map((row) => [String(row.question_id), Number(row.seq)]))
    },
    markShown(profileId: string, questionId: string): void {
      db.prepare(
        `INSERT OR REPLACE INTO shown (profile_id, question_id, seq)
         VALUES (?, ?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM shown WHERE profile_id = ?))`,
      ).run(profileId, questionId, profileId)
    },
    reset(profileId: string): void {
      for (const table of ['topic_state', 'journal', 'quiz', 'shown']) {
        db.prepare(`DELETE FROM ${table} WHERE profile_id = ?`).run(profileId)
      }
    },
    transaction<T>(fn: () => T): T {
      db.exec('BEGIN')
      try {
        const result = fn()
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close(): void {
      db.close()
    },
  }
}

export type Store = ReturnType<typeof createStore>
