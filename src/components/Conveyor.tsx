/** One crate per question: stamped right or wrong once answered. */
export function Conveyor({ length, outcomes, current }: { length: number; outcomes: boolean[]; current?: number }) {
  return (
    <ol className="conveyor" aria-label="Ход викторины">
      {Array.from({ length }, (_, index) => {
        const outcome = outcomes[index]
        const state = outcome === undefined ? (index === current ? 'current' : 'waiting') : outcome ? 'right' : 'wrong'
        const label = { current: 'сейчас', waiting: 'впереди', right: 'верно', wrong: 'неверно' }[state]
        return (
          <li key={index} className={`crate ${state}`} aria-label={`Вопрос ${index + 1}: ${label}`}>
            {state === 'right' ? '✓' : state === 'wrong' ? '✕' : index + 1}
          </li>
        )
      })}
    </ol>
  )
}
