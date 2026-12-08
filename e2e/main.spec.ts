import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'

interface BankEntry { text: string; options: string[]; correctIndex: number }

const bank: BankEntry[] = readdirSync('data/questions').flatMap((file) =>
  JSON.parse(readFileSync(`data/questions/${file}`, 'utf8')),
)

const shot = (page: Page, name: string) => page.screenshot({ path: `docs/screenshots/${name}.png`, fullPage: true, animations: 'disabled' })
const questionText = (page: Page) => page.getByRole('heading', { level: 1 }).innerText()

async function answer(page: Page, right: boolean) {
  const text = await questionText(page)
  const entry = bank.find((q) => q.text === text)!
  const index = right ? entry.correctIndex : (entry.correctIndex + 1) % 4
  await page.getByRole('button', { name: entry.options[index] }).click()
  await expect(page.getByRole('heading', { name: right ? 'Верно' : 'Неверно', exact: true })).toBeVisible()
}

test('builds a quiz, adapts to answers, survives a reload and resets', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()))

  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Собрать викторину' })).toBeDisabled()
  await page.getByRole('checkbox', { name: /Кино/ }).check()
  await page.getByRole('checkbox', { name: /История/ }).check()
  await shot(page, 'factory')

  await page.getByRole('button', { name: 'Собрать викторину' }).click()
  await expect(page.getByRole('status')).toContainText('Викторина собрана')
  await expect(page.getByText(/выпала с шансом 50 %/)).toBeVisible()
  await shot(page, 'question')

  await answer(page, false)
  await expect(page.getByText(/вес 1\.0 → 1\.4/)).toBeVisible()
  await shot(page, 'answer')
  await page.getByRole('button', { name: 'Следующий вопрос' }).click()

  const beforeReload = await questionText(page)
  await page.reload()
  await expect(page.getByRole('status')).toContainText('Продолжаем')
  expect(await questionText(page)).toBe(beforeReload)

  for (const [number, right] of [[2, true], [3, false], [4, true], [5, false]] as const) {
    await expect(page.getByText(`Вопрос ${number} из 5`)).toBeVisible()
    await answer(page, right)
    await page.getByRole('button', { name: number === 5 ? 'Посмотреть итог' : 'Следующий вопрос' }).click()
  }

  await expect(page.getByRole('heading', { name: '2 из 5' })).toBeVisible()
  await shot(page, 'result')

  await page.getByRole('button', { name: 'Все параметры и журнал' }).click()
  await expect(page.locator('.journal li')).toHaveCount(5)
  await shot(page, 'adaptation')

  await page.reload()
  await page.getByRole('button', { name: 'Адаптация' }).click()
  await expect(page.locator('.journal li')).toHaveCount(5)

  await page.getByRole('button', { name: 'Сбросить адаптацию' }).click()
  await page.getByRole('button', { name: 'Да, сбросить' }).click()
  await expect(page.getByRole('status')).toContainText('Адаптация сброшена')
  await expect(page.locator('.journal li')).toHaveCount(0)
  await expect(page.getByRole('row', { name: /Кино/ })).toContainText('вес 1.0')

  expect(errors).toEqual([])
})

test('fits a phone screen without horizontal scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

  await page.goto('/')
  await page.getByRole('checkbox', { name: /Технологии/ }).check()
  expect(await noOverflow()).toBe(true)
  await page.getByText('15', { exact: true }).click()
  await page.getByRole('button', { name: 'Собрать викторину' }).click()
  await expect(page.getByText('Вопрос 1 из 15')).toBeVisible()
  expect(await noOverflow()).toBe(true)
  await answer(page, true)
  await page.screenshot({ path: 'docs/screenshots/mobile.png', animations: 'disabled' })
  await page.getByRole('button', { name: 'Адаптация' }).click()
  await expect(page.getByRole('table')).toBeVisible()
  expect(await noOverflow()).toBe(true)
})
