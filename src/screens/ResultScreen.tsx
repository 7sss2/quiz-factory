import type { Change, QuizView } from '../../shared/types'
import { Conveyor } from '../components/Conveyor'
import { describeChange } from '../text'

interface Props {
  quiz: QuizView
  busy: boolean
  onAgain: () => void
  onNew: () => void
  onDetails: () => void
}

/** Collapses the per-answer changes into one "before → after" line per topic. */
function totals(changes: Change[]): Change[] {
  return [...new Set(changes.map((c) => c.topicId))].map((topicId) => {
    const own = changes.filter((c) => c.topicId === topicId)
    const first = own[0]
    const last = own[own.length - 1]
    return { ...last, weightBefore: first.weightBefore, levelBefore: first.levelBefore }
  })
}

// A level can move and move back within a quiz, so the "N in a row" cause is left out of totals.
const describeTotal = (change: Change) => describeChange(change).replace(/ \(.*\)$/, '')

export function ResultScreen({ quiz, busy, onAgain, onNew, onDetails }: Props) {
  return (
    <section>
      <p className="meta">Викторина пройдена. Верных ответов:</p>
      <h1 className="score">{quiz.score} из {quiz.length}</h1>
      <Conveyor length={quiz.length} outcomes={quiz.changes.map((c) => c.wasCorrect)} />

      <h2>Как изменилась фабрика</h2>
      <ul className="changes">
        {totals(quiz.changes).map((change) => (
          <li key={change.topicId}>{describeTotal(change)}</li>
        ))}
      </ul>

      <div className="actions">
        <button type="button" className="primary" disabled={busy} onClick={onAgain}>Собрать такую же</button>
        <button type="button" className="secondary" onClick={onNew}>Выбрать другие темы</button>
        <button type="button" className="link" onClick={onDetails}>Все параметры и журнал</button>
      </div>
    </section>
  )
}
