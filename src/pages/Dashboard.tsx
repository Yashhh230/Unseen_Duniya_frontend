import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Job } from '../api'
import { TOPIC_STATUSES } from '../types'

interface Dash {
  topics: Record<string, number>
  scripts: Record<string, number>
  pending_approvals: { script_id: number; topic_id: number; title: string }[]
  failed_jobs: Job[]
}

export default function Dashboard() {
  const [d, setD] = useState<Dash | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  useEffect(() => {
    api<Dash>('/dashboard').then(setD).catch(() => {})
    api<Job[]>('/jobs?limit=8').then(setJobs).catch(() => {})
  }, [])
  if (!d) return <div className="muted">Loading…</div>
  return (
    <div>
      <h1>Dashboard</h1>
      <h3>Topics</h3>
      <div className="stats">
        {TOPIC_STATUSES.map((s) => (
          <div className="stat card" key={s}><div className="stat-n">{d.topics[s] ?? 0}</div><div className="muted">{s}</div></div>
        ))}
      </div>
      <h3>Scripts</h3>
      <div className="stats">
        {['Draft', 'WaitingForApproval', 'Approved'].map((s) => (
          <div className="stat card" key={s}><div className="stat-n">{d.scripts[s] ?? 0}</div><div className="muted">{s}</div></div>
        ))}
      </div>
      <div className="two-col">
        <div className="card">
          <h3>Pending approvals</h3>
          {d.pending_approvals.length === 0 && <div className="muted">Nothing waiting.</div>}
          {d.pending_approvals.map((p) => (
            <div key={p.script_id}><Link to={`/topics/${p.topic_id}?tab=script`}>{p.title}</Link></div>
          ))}
        </div>
        <div className="card">
          <h3>Recent jobs</h3>
          {jobs.length === 0 && <div className="muted">No jobs yet.</div>}
          {jobs.map((j) => (
            <div key={j.id} className="row">
              <span>{j.kind}</span>
              <span className={`badge ${j.status}`}>{j.status}</span>
              {j.error && <span className="error small">{j.error}</span>}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
