import type { Topic } from './types'

export default function ResearchProgress({ r }: { r: NonNullable<Topic['research']> }) {
  return (
    <div className="progress small muted">
      <progress max={r.claims || 1} value={r.supported} aria-label="Claims supported by a source" />
      <span>{r.supported}/{r.claims} claims supported · {r.verified} verified · {r.sources} {r.sources === 1 ? 'source' : 'sources'}</span>
    </div>
  )
}
