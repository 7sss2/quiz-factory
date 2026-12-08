import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig } from '@playwright/test'

const PORT = 3100

export default defineConfig({
  testDir: 'e2e',
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1100, height: 900 },
    // PW_CHANNEL=chrome uses an installed Google Chrome instead of the bundled Chromium.
    channel: process.env.PW_CHANNEL,
  },
  webServer: {
    command: 'npm run build && npm start',
    url: `http://localhost:${PORT}`,
    env: { PORT: String(PORT), DB_PATH: join(mkdtempSync(join(tmpdir(), 'quiz-e2e-')), 'quiz.db') },
    reuseExistingServer: false,
  },
})
