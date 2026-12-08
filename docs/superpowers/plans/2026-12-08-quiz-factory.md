# Quiz Factory — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** веб-прототип «Фабрика опросников»: викторины по шести темам с видимой адаптацией под ответы.

**Architecture:** React-клиент ходит в Express по `/api`; состояние лежит в SQLite. Логика адаптации и выбора вопроса — чистые функции без базы и HTTP.

**Tech Stack:** Node ≥ 22.13, TypeScript 7, React 19, Vite 8, Express 5, `node:sqlite`, Vitest 5, Testing Library, Supertest, Playwright, tsx.

**Spec:** `docs/superpowers/specs/2026-12-08-quiz-factory-design.md`

## Global Constraints

- Код, идентификаторы и коммиты — на английском; интерфейс и документы — на русском.
- Никаких ключей, паролей, личных данных и внешних сетевых запросов (шрифты и картинки тоже локальные).
- `node:sqlite`: импортировать `DatabaseSync` — имя `Database` есть только в новых версиях Node.
- Темы: `cinema, music, history, science, geography, technology`. Уровни `1|2|3`. Длина викторины `5|10|15`.
- Вес: старт 1.0, ошибка +0.4, верный −0.2, границы 0.4…3.0, округление до 0.1.
- Уровень: старт 2, 2 верных подряд +1, 2 ошибки подряд −1, после смены серии = 0, границы 1…3.
- SQL только с параметрами. Объекты не мутируются: функции возвращают копии.
- Покрытие строк и веток ≥ 80 %.

## Review Focus

1. Двойной клик по варианту — засчитывается один ответ (Task 6: 409; Task 8: кнопки блокируются).
2. Перезагрузка страницы посреди викторины — тот же вопрос и счёт (Task 6, 9).
3. Сброс в другой вкладке во время викторины — ответ даёт 404, интерфейс возвращает на сборку с сообщением (Task 8).
4. Сервер недоступен — сообщение и «Повторить», не пустой экран (Task 8).
5. Испорченный или недоступный `localStorage` — создаётся новый id, приложение работает (Task 7).

## Файлы

```
shared/types.ts            общие типы
server/questionBank.ts     загрузка и проверка банка
server/adaptation.ts       правила веса и уровня
server/selection.ts        выбор следующего вопроса
server/store.ts            SQLite
server/quizService.ts      сценарии
server/app.ts              маршруты и проверка входа
server/index.ts            запуск
data/questions/*.json      6 файлов по 24 вопроса
src/{profileId,api,text}.ts
src/App.tsx, src/screens/*.tsx, src/components/ChangeNote.tsx, src/styles.css
tests/{server,client}/*    тесты Vitest
e2e/main.spec.ts           Playwright
```

---

### Task 1: Каркас и загрузка банка

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `shared/types.ts`, `server/questionBank.ts`; Test `tests/server/questionBank.test.ts`

**Interfaces — Produces:**

```ts
// shared/types.ts
export const TOPICS = [
  { id: 'cinema', title: 'Кино' }, { id: 'music', title: 'Музыка' },
  { id: 'history', title: 'История' }, { id: 'science', title: 'Наука' },
  { id: 'geography', title: 'География' }, { id: 'technology', title: 'Технологии' },
] as const
export type TopicId = (typeof TOPICS)[number]['id']
export type Level = 1 | 2 | 3
export const LENGTHS = [5, 10, 15] as const
export interface TopicState { topicId: TopicId; weight: number; level: Level; correctStreak: number; wrongStreak: number; answered: number; correct: number }
export interface Change { topicId: TopicId; at: string; wasCorrect: boolean; weightBefore: number; weightAfter: number; levelBefore: Level; levelAfter: Level; streak: number }
export interface Profile { topics: TopicState[]; journal: Change[] }
export interface PickReason { topicId: TopicId; weight: number; chance: number; level: Level; questionLevel: Level; kind: 'fresh' | 'near-level' | 'repeat' }
export interface PublicQuestion { id: string; topicId: TopicId; level: Level; text: string; options: string[] }
export interface Question extends PublicQuestion { correctIndex: number; explanation: string }
export interface QuizView { id: string; topics: TopicId[]; length: number; position: number; score: number; finished: boolean; question: PublicQuestion | null; reason: PickReason | null; changes: Change[] }
export interface AnswerResult { correct: boolean; correctIndex: number; explanation: string; change: Change; quiz: QuizView }
```

`loadBank(dir: string): Question[]` — читает `<topic>.json` (массив `{id, level, text, options, correctIndex, explanation}`), добавляет `topicId` из имени файла, бросает `Error` с именем файла и id.

Scripts: `dev` (concurrently: `tsx watch server/index.ts` + `vite`, прокси `/api` → 3001), `build` (`tsc --noEmit && vite build`), `start` (`tsx server/index.ts`), `test`, `test:coverage`, `test:e2e`. `tsx` — в `dependencies`. `engines.node: ">=22.13"`. `.gitignore`: `node_modules, dist, coverage, data/*.db*, test-results, playwright-report, .env*`.

- [ ] **Step 1:** настроить каркас, `npm install`.
- [ ] **Step 2:** тесты (банк во временной папке):

```ts
test('loads questions and takes topic from the file name', () => { expect(loadBank(dir)[0]).toMatchObject({ id: 'cinema-1', topicId: 'cinema', level: 1 }) })
test.each([
  ['duplicate id', [valid, valid]],
  ['three options', [{ ...valid, options: ['a', 'b', 'c'] }]],
  ['repeated options', [{ ...valid, options: ['a', 'a', 'b', 'c'] }]],
  ['correctIndex out of range', [{ ...valid, correctIndex: 4 }]],
  ['unknown level', [{ ...valid, level: 4 }]],
  ['empty text', [{ ...valid, text: '' }]],
])('rejects %s', (_name, items) => { expect(() => loadBank(write(items))).toThrow(/cinema/) })
```

- [ ] **Step 3:** `npm test` → FAIL (модуля нет). **Step 4:** реализовать. **Step 5:** `npm test` → PASS.
- [ ] **Step 6:** `git commit -m "chore: scaffold project and question bank loader"`

### Task 2: Банк вопросов

**Files:** Create `data/questions/{cinema,music,history,science,geography,technology}.json`; Test `tests/server/bankContent.test.ts`

- [ ] **Step 1:** тест:

```ts
const bank = loadBank('data/questions')
test('has 8 questions for every topic and level', () => {
  for (const { id } of TOPICS) for (const level of [1, 2, 3])
    expect(bank.filter(q => q.topicId === id && q.level === level)).toHaveLength(8)
})
test('has no repeated question texts', () => { expect(new Set(bank.map(q => q.text)).size).toBe(144) })
test('does not always put the right answer in the same place', () => {
  for (const i of [0, 1, 2, 3]) expect(bank.filter(q => q.correctIndex === i).length).toBeGreaterThan(20)
})
```

- [ ] **Step 2:** FAIL. **Step 3:** написать вопросы. Только устойчивые факты (без «самый на сегодня», рекордов и спорных дат). **Step 4:** PASS. **Step 5:** второй проход по фактам: каждый верный ответ и пояснение. **Step 6:** `git commit -m "feat: add question bank"`

### Task 3: Правила адаптации

**Files:** Create `server/adaptation.ts`; Test `tests/server/adaptation.test.ts`

**Produces:** `initialState(topicId: TopicId): TopicState`; `applyAnswer(state: TopicState, wasCorrect: boolean, at: string): { state: TopicState; change: Change }`. `change.streak` — длина серии вместе с этим ответом, до обнуления.

- [ ] **Step 1:** тесты (`run(...answers)` применяет ответы по очереди):

```ts
test('starts with weight 1.0 and level 2', () => expect(initialState('cinema')).toMatchObject({ weight: 1, level: 2, correctStreak: 0, wrongStreak: 0 }))
test('a wrong answer adds 0.4 to the weight', () => expect(run(false).weight).toBe(1.4))
test('a right answer takes 0.2 off', () => expect(run(true).weight).toBe(0.8))
test('weight stays within 0.4..3.0', () => { expect(run(...Array(10).fill(false)).weight).toBe(3); expect(run(...Array(10).fill(true)).weight).toBe(0.4) })
test('two right in a row raise the level and reset the streak', () => expect(run(true, true)).toMatchObject({ level: 3, correctStreak: 0 }))
test('two wrong in a row lower the level', () => expect(run(false, false).level).toBe(1))
test('a mixed pair keeps the level', () => expect(run(true, false).level).toBe(2))
test('level stays within 1..3', () => { expect(run(true, true, true, true).level).toBe(3); expect(run(false, false, false, false).level).toBe(1) })
test('does not mutate the input', () => { const s = initialState('cinema'); applyAnswer(s, true, AT); expect(s).toEqual(initialState('cinema')) })
test('describes the change', () => expect(applyAnswer(run(true), true, AT).change).toMatchObject({ weightBefore: 0.8, weightAfter: 0.6, levelBefore: 2, levelAfter: 3, streak: 2 }))
```

- [ ] **Step 2:** FAIL → **3:** реализовать → **4:** PASS → **5:** `git commit -m "feat: add adaptation rules"`

### Task 4: Выбор вопроса

**Files:** Create `server/selection.ts`; Test `tests/server/selection.test.ts`

**Consumes:** `initialState`. **Produces:**

```ts
pickQuestion(args: { bank: Question[]; states: TopicState[]; topics: TopicId[]; usedIds: ReadonlySet<string>; lastShown: ReadonlyMap<string, number>; random: () => number }): { question: Question; reason: PickReason }
```

Тема — по весу среди выбранных, у которых остались вопросы не из `usedIds`. Внутри темы: непоказанные текущего уровня (`fresh`) → непоказанные ближайшего уровня, при равенстве ниже (`near-level`) → давнее всех показанный (`repeat`). Среди равных кандидатов — `random`.

- [ ] **Step 1:** тесты:

```ts
test('picks topics in proportion to weight', () => { /* weights cinema 3, music 1: random 0.74 -> cinema, 0.76 -> music; reason.chance 0.75 / 0.25 */ })
test('picks an unseen question of the current level', () => expect(pick().reason).toMatchObject({ kind: 'fresh', questionLevel: 2 }))
test('falls back to the nearest level, lower first', () => expect(pick({ lastShown: allOfLevel(2) }).reason).toMatchObject({ kind: 'near-level', questionLevel: 1 }))
test('repeats the least recently shown when all were seen', () => { expect(pick({ lastShown }).question.id).toBe('oldest'); expect(pick({ lastShown }).reason.kind).toBe('repeat') })
test('never returns a question already used in this quiz', () => { /* all but one id in usedIds, random 0 and 0.999 */ })
test('ignores topics that were not selected', () => { /* topics ['music'] -> music for random 0 and 0.999 */ })
test('throws when nothing is left', () => expect(() => pick({ usedIds: everyId })).toThrow())
```

- [ ] **Step 2:** FAIL → **3:** реализовать → **4:** PASS → **5:** `git commit -m "feat: add weighted question selection"`

### Task 5: Хранилище

**Files:** Create `server/store.ts`; Test `tests/server/store.test.ts`

**Produces:**

```ts
interface QuizRecord { id: string; topics: TopicId[]; length: number; askedIds: string[]; currentId: string | null; reason: PickReason | null; score: number; changes: Change[] }
createStore(path: string): {
  getStates(p: string): TopicState[]            // всегда 6, недостающие — initialState
  saveState(p: string, s: TopicState): void
  addChange(p: string, c: Change): void
  getJournal(p: string, limit?: number): Change[]   // новые сверху, по умолчанию 30
  getQuiz(p: string): QuizRecord | null
  saveQuiz(p: string, q: QuizRecord): void      // одна викторина на профиль
  getLastShown(p: string): Map<string, number>  // id -> растущий номер показа
  markShown(p: string, questionId: string): void
  reset(p: string): void
  transaction<T>(fn: () => T): T
  close(): void
}
```

- [ ] **Step 1:** тесты (`:memory:` и временный файл):

```ts
test('returns six initial states for a new profile', ...)
test('keeps state after reopening the file', ...)       // saveState, close, createStore, level сохранён
test('keeps profiles apart', ...)
test('returns the journal newest first and limited', ...)
test('reset clears states, journal, quiz and history of one profile only', ...)
test('rolls back a failed transaction', () => { expect(() => store.transaction(() => { store.saveState(P, changed); throw new Error('x') })).toThrow('x'); expect(store.getStates(P)[0].weight).toBe(1) })
```

- [ ] **Step 2:** FAIL → **3:** реализовать → **4:** PASS → **5:** `git commit -m "feat: add sqlite store"`

### Task 6: Сервис и API

**Files:** Create `server/quizService.ts`, `server/app.ts`, `server/index.ts`; Test `tests/server/api.test.ts`

**Consumes:** Tasks 1, 3–5. **Produces:** `createQuizService({ store, bank, random, now })`; `createApp(service, { staticDir?: string }): Express`; маршруты из спеки. Ошибки — `{ error: { code, message } }`, `message` по-русски. Коды: `BAD_REQUEST` 400, `QUIZ_NOT_FOUND` 404, `ALREADY_ANSWERED` 409. `GET /api/quizzes/current` без викторины → `200 { quiz: null }`, с ней → `{ quiz: QuizView }`; `POST /api/quizzes` → `201 QuizView`; ответ → `AnswerResult`; `DELETE /api/profile` → свежий `Profile`.

Защита: заголовок `X-Profile-Id` по шаблону UUID; `topics` — непустой массив известных id (дубли убираются); `length` ∈ 5,10,15; `optionIndex` — целое 0…3; `express.json({ limit: '10kb' })`; `express-rate-limit` 300 запросов в минуту; внутренние ошибки логируются, клиенту — общий текст.

- [ ] **Step 1:** тесты через Supertest с реальным банком и `:memory:`:

```ts
test('creates a quiz without revealing the answer', ...)  // body.question не содержит correctIndex и explanation
test('a wrong answer raises the topic weight and explains the change', ...)  // change.weightAfter 1.4; GET /api/profile отдаёт то же и запись в journal
test('plays a whole quiz with no repeated questions', ...)  // 15 вопросов одной темы, finished true, score совпадает
test('returns the same question after a reload', ...)       // GET current дважды
test('rejects a second answer to the same question with 409', ...) // счёт и вес не меняются
test('reset restores defaults and drops the quiz', ...)     // затем ответ на старую викторину -> 404
test('does not expose another profile quiz', ...)           // 404
test.each([...])('rejects bad input with 400', ...)         // нет/кривой id, topics [], ['x'], length 7, optionIndex 4 / "1", битый JSON
test('answers unknown api routes with json 404', ...)
```

- [ ] **Step 2:** FAIL → **3:** реализовать; `index.ts` читает `PORT` (3001) и `DB_PATH` (`data/quiz.db`), отдаёт `dist/`, если он есть → **4:** PASS → **5:** `git commit -m "feat: add quiz api"`

### Task 7: Основа клиента

**Files:** Create `src/profileId.ts`, `src/api.ts`, `src/text.ts`; Test `tests/client/{profileId,api,text}.test.ts`

**Produces:** `getProfileId(storage?: Storage): string` (UUID v4 через `crypto.getRandomValues` — `randomUUID` нет вне https; ошибки storage → id в памяти); `api.{profile, reset, current, start, answer}` с типами из `shared/types.ts`; `class ApiError extends Error { status: number; code: string }` (сеть недоступна → `status 0`, `code 'NETWORK'`); `describeChange(c: Change): string`; `describeReason(r: PickReason): string`.

- [ ] **Step 1:** тесты:

```ts
test('reuses a stored id'); test('replaces a broken stored value'); test('works when storage throws')
test('sends the profile header'); test('turns an error body into ApiError'); test('reports network failure as NETWORK')
test('explains a level change', () => expect(describeChange(levelUp)).toBe('Кино: вес 0.8 → 0.6, сложность средняя → высокая (2 верных подряд)'))
test('explains a weight-only change', () => expect(describeChange(oneWrong)).toBe('Кино: вес 1.0 → 1.4, сложность средняя'))
test('explains why a question was picked', () => expect(describeReason(fresh)).toBe('Тема «Кино» выпала с шансом 75 % (вес 3.0). Сложность: средняя.'))
// near-level: добавляет « Новых вопросов этого уровня не осталось, взят соседний.»; repeat: « Все вопросы темы уже были, повторяем давний.»
```

- [ ] **Step 2:** FAIL → **3:** реализовать → **4:** PASS → **5:** `git commit -m "feat: add client api and explanations"`

### Task 8: Экраны и стиль

**Files:** Create `index.html`, `src/main.tsx`, `src/App.tsx`, `src/screens/{Factory,Quiz,Result,Adaptation}Screen.tsx`, `src/components/ChangeNote.tsx`, `src/styles.css`; Test `tests/client/App.test.tsx`

**Consumes:** Task 7. Навыки: `frontend-design` для стиля. Требования: ширина от 360 px, управление с клавиатуры, видимый фокус, верно/неверно различаются не только цветом, `aria-live` для результата ответа, `prefers-reduced-motion`.

- [ ] **Step 1:** тесты (Testing Library, `fetch` подменён):

```ts
test('cannot build a quiz without a topic')
test('shows why the question was picked')
test('shows the result and what changed after answering')   // «Неверно», верный вариант, пояснение, «вес 1.0 → 1.4»
test('ignores a second click while the answer is being sent') // один POST
test('walks to the result screen after the last question')
test('resumes an unfinished quiz on load')
test('returns to the factory with a message when the quiz was reset elsewhere')  // 404
test('offers retry when the server is unreachable')
test('resets adaptation only after confirmation and says it did')
```

- [ ] **Step 2:** FAIL → **3:** реализовать → **4:** PASS → **5:** проверить глазами в браузере (десктоп и 375 px) → **6:** `git commit -m "feat: add quiz screens"`

### Task 9: Сквозной тест и скриншоты

**Files:** Create `playwright.config.ts`, `e2e/main.spec.ts`, `docs/screenshots/*.png`

`webServer`: `npm run build && npm start`, `PORT=3100`, `DB_PATH` во временной папке. Верный ответ тест берёт из JSON-банка по тексту вопроса.

- [ ] **Step 1:** сценарий: выбрать две темы, длину 5 → отвечать, чередуя верно/неверно → перезагрузить посреди викторины (тот же вопрос) → итог → «Адаптация» показывает изменённые веса → сброс → веса 1.0. Скриншоты: `factory, question, answer, result, adaptation, mobile`.
- [ ] **Step 2:** `npm run test:e2e` → PASS, дефекты исправить через тест. **Step 3:** `git commit -m "test: add end-to-end scenario and screenshots"`

### Task 10: README, история, финальная проверка

**Files:** Create `README.md`, `docs/ai-history.md`

- [ ] **Step 1:** README: запуск, проверка (команды и ручной сценарий на 3 минуты), данные, сигналы адаптации, начальные параметры, правила и ограничения, где состояние и как сбросить, внешние сервисы (их нет; ключи не нужны), ключевые решения в коде и дизайне, известные ограничения (id профиля — не авторизация; вопросы повторяются; факты проверял только автор; на бесплатном хостинге без диска база обнуляется; `node:sqlite` помечен экспериментальным).
- [ ] **Step 2:** `docs/ai-history.md`: сообщения пользователя и ответы по порядку, без служебных данных, путей, имён других проектов и почты.
- [ ] **Step 3:** просмотр всей разницы; поиск секретов и личных данных по репозиторию и истории git.
- [ ] **Step 4:** проверка с чистого клона: `npm ci && npm test && npm run test:coverage && npm run build && npm run test:e2e`.
- [ ] **Step 5:** `git commit -m "docs: add readme and ai history"`. Публикация и деплой — только после подтверждения.
