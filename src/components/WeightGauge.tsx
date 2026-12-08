import { formatWeight } from '../text'

const MAX_WEIGHT = 3

export function WeightGauge({ weight }: { weight: number }) {
  return (
    <span className="gauge">
      <span className="gauge-track" aria-hidden="true">
        <span className="gauge-fill" style={{ width: `${(weight / MAX_WEIGHT) * 100}%` }} />
      </span>
      <span>вес {formatWeight(weight)}</span>
    </span>
  )
}
