import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, canEdit, waitJob } from '../api'
import { useAuth } from '../auth'
import { PILLARS, TOPIC_STATUSES, type Topic } from '../types'

export default function Topics() {
  const { user } = useAuth()
  const editor = canEdit(user)
  const [topics, setTopics] = useState<Topic[] | null>(null)
  const [status, setStatus] = useState('')
  const [pillar, setPillar] = useState('')
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ title: '', pillar: PILLARS[0], summary: '' })

  const load = useCallback(() => {
    const p = new URLSearchParams()
    if (status) p.set('status', status)
    if (pillar) p.set('pillar', pillar)
    if (q) p.set('q', q)
    api<Topic[]>('/topics?' + p).then(setTopics).catch((e) => setMsg(e.message))
  }, [status, pillar, q])
  useEffect(load, [load])

  const discover = async () => {
    setBusy(true)
    setMsg('Discovering topics…')
    try {
      const { job_id } = await api<{ job_id: number }>('/topics/discover', { body: { pillar: pillar || null, count: 5 } })
      const j = await waitJob(job_id)
      setMsg(`Added ${j.result.created ?? 0} new topics (provider: ${j.result.provider}).`)
      load()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Discovery failed')
    } finally {
      setBusy(false)
    }
  }

  const setTopicStatus = async (t: Topic, s: string) => {
    try {
      await api(`/topics/${t.id}/status`, { method: 'PATCH', body: { status: s } })
      load()
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Failed')
    }
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await api('/topics', { body: { ...form, scores: {} } })
      setForm({ title: '', pillar: PILLARS[0], summary: '' })
      setAdding(false)
      load()
    } catch (x) {
      setMsg(x instanceof Error ? x.message : 'Failed')
    }
  }

  return (
    <div>
      <div className="head">
        <h1>Discover Stories</h1>
        {editor && (
          <div className="actions">
            <button className="btn" onClick={() => setAdding(!adding)}>+ Add topic</button>
            <button className="btn primary" onClick={discover} disabled={busy}>{busy ? 'Working…' : 'Discover topics'}</button>
          </div>
        )}
      </div>
      {msg && <div className="notice">{msg}</div>}

      {adding && (
        <form className="card form" onSubmit={add}>
          <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required minLength={3} /></label>
          <label>Pillar
            <select value={form.pillar} onChange={(e) => setForm({ ...form, pillar: e.target.value })}>
              {PILLARS.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Summary<textarea value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} rows={2} /></label>
          <button className="btn primary">Save topic</button>
          <div className="muted small">Scores start at 0; open the topic to set them.</div>
        </form>
      )}

      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {TOPIC_STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={pillar} onChange={(e) => setPillar(e.target.value)}>
          <option value="">All pillars</option>
          {PILLARS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <input placeholder="Search title…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {!topics ? <div className="muted">Loading…</div> : topics.length === 0 ? (
        <div className="muted">No topics. {editor ? 'Click “Discover topics” to get suggestions.' : ''}</div>
      ) : (
        <table className="table">
          <thead><tr><th>Score</th><th>Topic</th><th>Pillar</th><th>Status</th>{editor && <th>Actions</th>}</tr></thead>
          <tbody>
            {topics.map((t) => (
              <tr key={t.id}>
                <td><span className="score">{t.total_score.toFixed(0)}</span></td>
                <td><Link to={`/topics/${t.id}`}>{t.title}</Link><div className="muted small">{t.summary}</div></td>
                <td>{t.pillar}</td>
                <td><span className={`badge ${t.status}`}>{t.status}</span></td>
                {editor && (
                  <td className="actions">
                    {t.status === 'Discovered' && <button className="btn sm" onClick={() => setTopicStatus(t, 'Shortlisted')}>Shortlist</button>}
                    {(t.status === 'Discovered' || t.status === 'Shortlisted') && <button className="btn sm primary" onClick={() => setTopicStatus(t, 'Selected')}>Select</button>}
                    {['Discovered', 'Shortlisted', 'Selected'].includes(t.status) && <button className="btn sm" onClick={() => setTopicStatus(t, 'Rejected')}>Reject</button>}
                    {!['Archived', 'Rejected'].includes(t.status) && <button className="btn sm" onClick={() => setTopicStatus(t, 'Archived')}>Archive</button>}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
