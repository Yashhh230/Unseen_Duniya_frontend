import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { label, nextStep, topicLink } from '../labels'
import type { Topic } from '../types'

interface Row { id: number; topic_id: number; title: string; status: string; current_version: number; approved_version: number | null }

export default function Scripts() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [topics, setTopics] = useState<Topic[]>([])
  const [error, setError] = useState('')
  const status = useSearchParams()[0].get('status') ?? ''
  useEffect(() => {
    api<Row[]>('/scripts').then(setRows).catch((e) => { setError(e.message); setRows([]) })
    api<Topic[]>('/topics').then(setTopics).catch(() => {})
  }, [])
  if (!rows) return <div className="muted">Loading…</div>

  const written = rows.filter((r) => r.current_version > 0)
  const shown = written.filter((r) => !status || r.status === status)
  const waiting = topics.filter((t) => !t.script_status && ['Selected', 'Researching', 'ResearchCompleted'].includes(t.status))
  return (
    <div>
      <h1>Scripts</h1>
      {error && <div className="error">{error}</div>}
      {status && <p className="muted">Showing: {label(status)} · <Link to="/scripts">Show all</Link></p>}
      {shown.length > 0 && (
        <div className="card">
          {shown.map((r) => (
            <div className="row" key={r.id}>
              <Link to={topicLink(r.topic_id, 'script')}>{r.title}</Link>
              <span className={`badge ${r.status}`}>{label(r.status)}</span>
              <span className="muted">v{r.current_version}{r.approved_version ? ` · approved v${r.approved_version}` : ''}</span>
            </div>
          ))}
        </div>
      )}
      {shown.length === 0 && (
        <div className="card">
          <p className="muted">{status ? 'No scripts with this status.' : 'No scripts yet.'}</p>
          {!status && waiting.length === 0 && <Link className="btn primary" to="/topics?status=Selected">Choose a selected topic</Link>}
        </div>
      )}
      {!status && waiting.length > 0 && (
        <div className="card">
          <h3>Topics ready to work on</h3>
          {waiting.map((t) => {
            const step = nextStep(t)!
            return (
              <div className="row" key={t.id}>
                <Link to={`/topics/${t.id}`}>{t.title}</Link>
                <span className={`badge ${t.status}`}>{label(t.status)}</span>
                <span className="spacer" />
                <Link className="btn sm" to={topicLink(t.id, step.tab)}>{step.text}</Link>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
