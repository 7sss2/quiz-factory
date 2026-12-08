import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { loadBank } from './questionBank'
import { createQuizService } from './quizService'
import { createStore } from './store'

const root = fileURLToPath(new URL('..', import.meta.url))
const port = Number(process.env.PORT) || 3001
const dbPath = process.env.DB_PATH || join(root, 'data', 'quiz.db')
const dist = join(root, 'dist')

const service = createQuizService({ store: createStore(dbPath), bank: loadBank(join(root, 'data', 'questions')) })
const app = createApp(service, { staticDir: existsSync(join(dist, 'index.html')) ? dist : undefined })

app.listen(port, (error) => {
  if (error) throw error
  console.log(`Quiz Factory: http://localhost:${port}`)
})
