import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'

interface Row { id: number; topic_id: number; title: string; status: string; current_version: number; approved_version: number | null }

export default function Scripts() {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => { api<Row[]>('/scripts').then(setRows).catch(() => setRows([])) }, [])
  if (!rows) return <div className="muted">Loading…</div>
  return (
    <div>
      <h1>Scripts</h1>
      {rows.length === 0 && <div className="muted">No scripts yet. Select a topic, build its research, then generate a script.</div>}
      <div className="card">
        {rows.map((r) => (
          <div className="row" key={r.id}>
            <Link to={`/topics/${r.topic_id}?tab=script`}>{r.title}</Link>
            <span className={`badge ${r.status}`}>{r.status}</span>
            <span className="muted">v{r.current_version}{r.approved_version ? ` · approved v${r.approved_version}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
