import { useState } from 'react'
import { LENGTHS, TOPICS, type Profile, type TopicId } from '../../shared/types'
import { WeightGauge } from '../components/WeightGauge'
import { LEVEL_NAMES, topicTitle } from '../text'

interface Props {
  profile: Profile
  busy: boolean
  unfinished: boolean
  onStart: (topics: TopicId[], length: number) => void
  onResume: () => void
}

export function FactoryScreen({ profile, busy, unfinished, onStart, onResume }: Props) {
  const [topics, setTopics] = useState<TopicId[]>([])
  const [length, setLength] = useState<number>(LENGTHS[0])

  const toggle = (id: TopicId) => setTopics(topics.includes(id) ? topics.filter((t) => t !== id) : [...topics, id])
  const chosen = profile.topics.filter((t) => topics.includes(t.topicId))
  const total = chosen.reduce((sum, t) => sum + t.weight, 0)
  const mix = chosen.map((t) => `${topicTitle(t.topicId)} ${Math.round((t.weight / total) * 100)} %`).join(', ')

  return (
    <section>
      <h1>Соберите викторину</h1>
      <p className="lead">Фабрика запоминает ответы: темы с ошибками выпадают чаще, а сложность подстраивается под вас.</p>

      {unfinished && (
        <div className="resume">
          <p>Есть незаконченная викторина. Новая сборка заменит её.</p>
          <button type="button" className="secondary" onClick={onResume}>Продолжить викторину</button>
        </div>
      )}

      <fieldset>
        <legend>Темы</legend>
        <div className="topics">
          {TOPICS.map(({ id, title }) => {
            const state = profile.topics.find((t) => t.topicId === id)!
            return (
              <label key={id} className="topic">
                <input type="checkbox" checked={topics.includes(id)} onChange={() => toggle(id)} />
                <span className="topic-title">{title}</span>
                <span className="topic-meta">сложность {LEVEL_NAMES[state.level]}</span>
                <WeightGauge weight={state.weight} />
              </label>
            )
          })}
        </div>
      </fieldset>

      <fieldset>
        <legend>Сколько вопросов</legend>
        <div className="lengths">
          {LENGTHS.map((n) => (
            <label key={n} className="length">
              <input type="radio" name="length" checked={length === n} onChange={() => setLength(n)} />
              <span>{n}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <p className="mix">{chosen.length === 0 ? 'Отметьте хотя бы одну тему.' : `Шанс темы в следующем вопросе: ${mix}.`}</p>
      <button type="button" className="primary" disabled={chosen.length === 0 || busy} onClick={() => onStart(topics, length)}>
        Собрать викторину
      </button>
    </section>
  )
}
