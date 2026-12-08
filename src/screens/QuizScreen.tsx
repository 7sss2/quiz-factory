import type { QuizView } from '../../shared/types'
import { Conveyor } from '../components/Conveyor'
import { describeChange, describeReason, topicTitle } from '../text'
import type { Answered } from '../useFactory'

interface Props {
  quiz: QuizView
  answered: Answered | null
  busy: boolean
  onAnswer: (choice: number) => void
  onNext: () => void
  onLeave: () => void
}

// On a short screen the outcome and the next button appear below the fold.
const reveal = (node: HTMLElement | null) => node?.scrollIntoView?.({ block: 'nearest' })

export function QuizScreen({ quiz, answered, busy, onAnswer, onNext, onLeave }: Props) {
  const question = quiz.question!
  const outcomes = [...quiz.changes.map((c) => c.wasCorrect), ...(answered ? [answered.result.correct] : [])]

  const mark = (index: number) => {
    if (!answered) return null
    if (index === answered.result.correctIndex) return { className: 'right', label: '✓ Верный ответ' }
    if (index === answered.choice) return { className: 'wrong', label: '✕ Ваш ответ' }
    return null
  }

  return (
    <section>
      <Conveyor length={quiz.length} outcomes={outcomes} current={quiz.position - 1} />
      <p className="meta">
        Вопрос {quiz.position} из {quiz.length}, тема «{topicTitle(question.topicId)}»
      </p>
      <h1 className="question">{question.text}</h1>

      <div className="options">
        {question.options.map((option, index) => {
          const marked = mark(index)
          return (
            <button
              key={`${question.id}-${index}`}
              type="button"
              className={`option ${marked?.className ?? ''}`}
              aria-disabled={answered !== null || busy}
              onClick={() => !answered && !busy && onAnswer(index)}
            >
              <span>{option}</span>
              {marked && <span className="option-mark">{marked.label}</span>}
            </button>
          )
        })}
      </div>

      <div aria-live="polite">
        {answered && (
          <div className={`feedback ${answered.result.correct ? 'right' : 'wrong'}`} ref={reveal}>
            <h2>{answered.result.correct ? 'Верно' : 'Неверно'}</h2>
            <p>{answered.result.explanation}</p>
            <h3>Что изменилось</h3>
            <p>{describeChange(answered.result.change)}</p>
            <button type="button" className="primary" onClick={onNext}>
              {answered.result.quiz.finished ? 'Посмотреть итог' : 'Следующий вопрос'}
            </button>
          </div>
        )}
      </div>

      {quiz.reason && (
        <aside className="reason">
          <h2>Почему этот вопрос</h2>
          <p>{describeReason(quiz.reason)}</p>
        </aside>
      )}
      <button type="button" className="link" onClick={onLeave}>Выйти к сборке</button>
    </section>
  )
}
