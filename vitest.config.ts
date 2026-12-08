import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      include: ['server/**', 'src/**/*.{ts,tsx}'],
      exclude: ['server/index.ts', 'src/main.tsx'],
      thresholds: { lines: 80, branches: 80, functions: 80, statements: 80 },
    },
  },
})
