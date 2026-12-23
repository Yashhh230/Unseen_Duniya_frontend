import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Job } from '../api'
import { jobLink, jobTitle, when } from '../jobs'
import { label, topicLink } from '../labels'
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
  const [error, setError] = useState('')
  useEffect(() => {
    api<Dash>('/dashboard').then(setD).catch((e) => setError(e.message))
    api<Job[]>('/jobs?limit=8').then(setJobs).catch(() => {})
  }, [])
  if (error) return <div className="error">{error}</div>
  if (!d) return <div className="muted">Loading…</div>
  return (
    <div>
      <h1>Dashboard</h1>
      <h3>Topics</h3>
      <div className="stats">
        {TOPIC_STATUSES.map((s) => (
          <Link className="stat card" key={s} to={`/topics?status=${s}`}><div className="stat-n">{d.topics[s] ?? 0}</div><div className="muted">{label(s)}</div></Link>
        ))}
      </div>
      <h3>Scripts</h3>
      <div className="stats">
        {['Draft', 'WaitingForApproval', 'Approved'].map((s) => (
          <Link className="stat card" key={s} to={`/scripts?status=${s}`}><div className="stat-n">{d.scripts[s] ?? 0}</div><div className="muted">{label(s)}</div></Link>
        ))}
      </div>
      <div className="two-col">
        <div className="card">
          <h3>Pending approvals</h3>
          {d.pending_approvals.length === 0 && <div className="muted">Nothing waiting.</div>}
          {d.pending_approvals.map((p) => (
            <div key={p.script_id}><Link to={topicLink(p.topic_id, 'script')}>{p.title}</Link></div>
          ))}
        </div>
        <div className="card">
          <h3>Recent jobs</h3>
          {jobs.length === 0 && <div className="muted">No jobs yet.</div>}
          {jobs.map((j) => {
            const to = jobLink(j)
            return (
              <div key={j.id} className="job">
                <div className="row">
                  <span>{jobTitle(j)}</span>
                  <span className={`badge ${j.status}`}>{j.status}</span>
                </div>
                <div className="small muted">
                  {when(j.created_at)}
                  {j.topic_title && <> · {to ? <Link to={to}>{j.topic_title}</Link> : j.topic_title}</>}
                </div>
                {j.status === 'Failed' && (
                  <div className="small">
                    <span className="error">{j.error}</span>{to && <> · <Link to={to}>Open to retry</Link></>}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
