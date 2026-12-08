import { useState } from 'react'
import type { Profile, TopicState } from '../../shared/types'
import { WeightGauge } from '../components/WeightGauge'
import { describeChange, LEVEL_NAMES, topicTitle } from '../text'

interface Props {
  profile: Profile
  busy: boolean
  onReset: () => void
}

function streakText({ correctStreak, wrongStreak }: TopicState): string {
  if (correctStreak > 0) return `${correctStreak} верный`
  if (wrongStreak > 0) return `${wrongStreak} ошибка`
  return 'нет'
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })

export function AdaptationScreen({ profile, busy, onReset }: Props) {
  const [confirming, setConfirming] = useState(false)

  return (
    <section>
      <h1>Что фабрика о вас знает</h1>
      <p className="lead">Эти параметры сохраняются на сервере и решают, какой вопрос выпадет дальше.</p>

      <table>
        <thead>
          <tr>
            <th scope="col">Тема</th>
            <th scope="col">Вес</th>
            <th scope="col">Сложность</th>
            <th scope="col">Серия</th>
            <th scope="col">Верно</th>
          </tr>
        </thead>
        <tbody>
          {profile.topics.map((state) => (
            <tr key={state.topicId}>
              <th scope="row">{topicTitle(state.topicId)}</th>
              <td><WeightGauge weight={state.weight} /></td>
              <td data-label="Сложность">{LEVEL_NAMES[state.level]}</td>
              <td data-label="Серия">{streakText(state)}</td>
              <td data-label="Верно">{state.correct} из {state.answered}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h2>Правила</h2>
      <ul>
        <li>Старт: вес 1.0, сложность средняя.</li>
        <li>Ошибка прибавляет теме 0.4 веса, верный ответ отнимает 0.2. Границы: 0.4 и 3.0.</li>
        <li>Два верных подряд повышают сложность темы, две ошибки подряд понижают.</li>
        <li>Чем больше вес, тем чаще тема выпадает среди выбранных.</li>
      </ul>

      <h2>Последние изменения</h2>
      {profile.journal.length === 0 ? (
        <p>Пока пусто. Ответьте на несколько вопросов, и здесь появится, что и почему изменилось.</p>
      ) : (
        <ol className="journal">
          {profile.journal.map((change, index) => (
            <li key={`${change.at}-${index}`}>
              <time dateTime={change.at}>{time(change.at)}</time>
              <span>{change.wasCorrect ? '✓ верно' : '✕ ошибка'}</span>
              <span>{describeChange(change)}</span>
            </li>
          ))}
        </ol>
      )}

      {confirming ? (
        <div className="confirm">
          <p>Сбросить? Веса, сложность, журнал и незаконченная викторина пропадут.</p>
          <button type="button" className="danger" disabled={busy} onClick={() => { setConfirming(false); onReset() }}>
            Да, сбросить
          </button>
          <button type="button" className="secondary" onClick={() => setConfirming(false)}>Отмена</button>
        </div>
      ) : (
        <button type="button" className="secondary" onClick={() => setConfirming(true)}>Сбросить адаптацию</button>
      )}
    </section>
  )
}
