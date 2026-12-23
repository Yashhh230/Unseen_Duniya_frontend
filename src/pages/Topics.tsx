import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, canEdit, waitJob } from '../api'
import { useAuth } from '../auth'
import { label, nextStep, topicLink } from '../labels'
import ResearchProgress from '../ResearchProgress'
import RowMenu from '../RowMenu'
import { CRITERIA, PILLARS, TOPIC_STATUSES, type Topic } from '../types'

const SORTS: Record<string, (a: Topic, b: Topic) => number> = {
  'Highest score': (a, b) => b.total_score - a.total_score || b.id - a.id,
  'Newest first': (a, b) => b.id - a.id,
  'Title A–Z': (a, b) => a.title.localeCompare(b.title),
  'Status': (a, b) => TOPIC_STATUSES.indexOf(a.status) - TOPIC_STATUSES.indexOf(b.status) || b.total_score - a.total_score,
}

/** Hover text for the score: each criterion out of 10 and its weight. */
const breakdown = (t: Topic, weights: Record<string, number>) =>
  CRITERIA.map(([k, name]) => `${name}: ${t.scores[k] ?? 0}/10${weights[k] ? ` (weight ${Math.round(weights[k] * 100)}%)` : ''}`).join('\n')

export default function Topics() {
  const { user } = useAuth()
  const editor = canEdit(user)
  const [topics, setTopics] = useState<Topic[] | null>(null)
  const [sp, setSp] = useSearchParams()
  const status = sp.get('status') ?? ''
  const setStatus = (s: string) => setSp(s ? { status: s } : {})
  const [sort, setSort] = useState('Highest score')
  const [weights, setWeights] = useState<Record<string, number>>({})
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
  useEffect(() => { api<{ weights: Record<string, number> }>('/topics/weights').then((x) => setWeights(x.weights)).catch(() => {}) }, [])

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
          {TOPIC_STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
        </select>
        <select value={pillar} onChange={(e) => setPillar(e.target.value)}>
          <option value="">All pillars</option>
          {PILLARS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <input placeholder="Search title…" value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="spacer" />
        <select aria-label="Sort topics" value={sort} onChange={(e) => setSort(e.target.value)}>
          {Object.keys(SORTS).map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>

      {!topics ? <div className="muted">Loading…</div> : topics.length === 0 ? (
        <div className="muted">No topics. {editor ? 'Click “Discover topics” to get suggestions.' : ''}</div>
      ) : (
        <table className="table">
          <thead><tr><th>Score</th><th>Topic</th><th>Pillar</th><th>Status</th><th>Next step</th></tr></thead>
          <tbody>
            {[...topics].sort(SORTS[sort]).map((t) => {
              const step = nextStep(t)
              const selectable = t.status === 'Discovered' || t.status === 'Shortlisted'
              const more = [
                ...(t.status === 'Discovered' ? [{ text: 'Shortlist', run: () => setTopicStatus(t, 'Shortlisted') }] : []),
                ...(['Discovered', 'Shortlisted', 'Selected'].includes(t.status) ? [{ text: 'Reject', run: () => setTopicStatus(t, 'Rejected') }] : []),
                ...(!['Archived', 'Rejected'].includes(t.status) ? [{ text: 'Archive', run: () => setTopicStatus(t, 'Archived') }] : []),
              ]
              return (
                <tr key={t.id}>
                  <td><span className="score" tabIndex={0} title={breakdown(t, weights)}>{t.total_score.toFixed(0)}</span></td>
                  <td>
                    <Link to={`/topics/${t.id}`}>{t.title}</Link>
                    <div className="muted small">{t.summary}</div>
                    {t.research && <ResearchProgress r={t.research} />}
                  </td>
                  <td>{t.pillar}</td>
                  <td><span className={`badge ${t.status}`}>{label(t.status)}</span></td>
                  <td>
                    <div className="actions end">
                      {step && <Link className="btn sm primary" to={topicLink(t.id, step.tab)}>{step.text}</Link>}
                      {editor && selectable && <button className="btn sm primary" onClick={() => setTopicStatus(t, 'Selected')}>Select</button>}
                      {editor && more.length > 0 && <RowMenu title={t.title} items={more} />}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
