import { AdaptationScreen } from './screens/AdaptationScreen'
import { FactoryScreen } from './screens/FactoryScreen'
import { QuizScreen } from './screens/QuizScreen'
import { ResultScreen } from './screens/ResultScreen'
import { useFactory } from './useFactory'

export function App() {
  const factory = useFactory()
  const { screen, profile, quiz, status, error, open } = factory
  const unfinished = quiz !== null && !quiz.finished

  return (
    <div className="page">
      <header className="masthead">
        <p className="brand">Фабрика опросников</p>
        <nav>
          <button type="button" aria-current={screen === 'adaptation' ? undefined : 'page'} onClick={() => open(unfinished ? 'quiz' : 'factory')}>
            {unfinished ? 'Викторина' : 'Сборка'}
          </button>
          <button type="button" aria-current={screen === 'adaptation' ? 'page' : undefined} onClick={() => open('adaptation')}>
            Адаптация
          </button>
        </nav>
      </header>

      <main>
        <p className="status" role="status">{status}</p>
        {error && (
          <div className="error" role="alert">
            <p>{error.message}</p>
            <button type="button" className="secondary" onClick={error.retry}>Повторить</button>
          </div>
        )}

        {!profile && !error && <p>Загружаем цех…</p>}
        {profile && screen === 'factory' && (
          <FactoryScreen profile={profile} busy={factory.busy} unfinished={unfinished} onStart={factory.start} onResume={() => open('quiz')} />
        )}
        {profile && screen === 'quiz' && quiz?.question && (
          <QuizScreen
            quiz={quiz}
            answered={factory.answered}
            busy={factory.busy}
            onAnswer={factory.answer}
            onNext={factory.next}
            onLeave={() => open('factory')}
          />
        )}
        {profile && screen === 'result' && quiz && (
          <ResultScreen
            quiz={quiz}
            busy={factory.busy}
            onAgain={() => factory.start(quiz.topics, quiz.length)}
            onNew={() => open('factory')}
            onDetails={() => open('adaptation')}
          />
        )}
        {profile && screen === 'adaptation' && <AdaptationScreen profile={profile} busy={factory.busy} onReset={factory.reset} />}
      </main>
    </div>
  )
}
