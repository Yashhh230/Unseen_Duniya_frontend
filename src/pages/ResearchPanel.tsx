import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, waitJob } from '../api'
import type { ClaimLink, Dossier, Topic } from '../types'

const STANCES = ['none', 'supports', 'contradicts'] as const

export default function ResearchPanel({ topic, editor, onTopicChange }: { topic: Topic; editor: boolean; onTopicChange: () => void }) {
  const [d, setD] = useState<Dossier | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [src, setSrc] = useState({ title: '', url: '', publisher: '', published_at: '', excerpt: '' })
  const [newClaim, setNewClaim] = useState('')

  const load = useCallback(() => {
    if (!topic.dossier_id) { setD(null); return }
    api<Dossier>(`/research/${topic.dossier_id}`).then(setD).catch((e) => setMsg(e.message))
  }, [topic.dossier_id])
  useEffect(load, [load])

  const apply = (x: Dossier) => { setD(x); onTopicChange() }
  const guard = async (fn: () => Promise<void>) => {
    setMsg('')
    try { await fn() } catch (e) { setMsg(e instanceof Error ? e.message : 'Failed') }
  }

  const start = () => guard(async () => {
    setBusy(true)
    try {
      const r = await api<{ job_id: number }>(`/research/${topic.id}/start`, { method: 'POST' })
      await waitJob(r.job_id)
      onTopicChange()
    } finally { setBusy(false) }
  })

  const addSource = (e: FormEvent) => {
    e.preventDefault()
    guard(async () => {
      apply(await api<Dossier>(`/research/${d!.id}/sources`, { body: src }))
      setSrc({ title: '', url: '', publisher: '', published_at: '', excerpt: '' })
    })
  }

  const setLink = (claimId: number, current: ClaimLink[], sourceId: number, stance: string) => {
    const links = current.filter((l) => l.source_id !== sourceId)
    if (stance !== 'none') links.push({ source_id: sourceId, stance: stance as ClaimLink['stance'], note: '' })
    guard(async () => apply(await api<Dossier>(`/research/claims/${claimId}/links`, { method: 'PUT', body: { links } })))
  }

  if (!topic.dossier_id || !d) {
    return (
      <div className="card">
        <p>No research dossier yet.</p>
        {msg && <div className="error">{msg}</div>}
        {topic.status === 'Selected' || topic.status === 'Researching'
          ? editor && <button className="btn primary" onClick={start} disabled={busy}>{busy ? 'Proposing claims…' : 'Start research'}</button>
          : <p className="muted">Select this topic first (Discover Stories → Select).</p>}
      </div>
    )
  }

  return (
    <div>
      {msg && <div className="error">{msg}</div>}
      <div className="stats small-stats">
        {Object.entries(d.counts).map(([k, v]) => <div key={k} className="stat card"><div className="stat-n">{v}</div><div className="muted">{k}</div></div>)}
      </div>
      <p className="muted small">
        Claims are only usable in a script once at least one source supports them and none contradict. AI-proposed claims
        start Unverified; the AI never supplies sources — add them yourself.
      </p>

      <div className="two-col">
        <div>
          <h3>Sources ({d.sources.length})</h3>
          {d.sources.map((s) => (
            <div className="card" key={s.id}>
              <div><b>[{s.id}]</b> <a href={s.url} target="_blank" rel="noreferrer noopener">{s.title}</a></div>
              <div className="muted small">{[s.publisher, s.published_at, `retrieved ${new Date(s.retrieved_at).toLocaleDateString()}`].filter(Boolean).join(' · ')}</div>
              {s.excerpt && <div className="small quote">{s.excerpt}</div>}
              {editor && <button className="link small" onClick={() => guard(async () => apply(await api<Dossier>(`/research/sources/${s.id}`, { method: 'DELETE' })))}>Remove</button>}
            </div>
          ))}
          {editor && (
            <form className="card form" onSubmit={addSource}>
              <b>Add source</b>
              <input placeholder="Title" value={src.title} onChange={(e) => setSrc({ ...src, title: e.target.value })} required />
              <input placeholder="https://…" value={src.url} onChange={(e) => setSrc({ ...src, url: e.target.value })} required />
              <div className="row">
                <input placeholder="Publisher" value={src.publisher} onChange={(e) => setSrc({ ...src, publisher: e.target.value })} />
                <input placeholder="Published (YYYY-MM-DD)" value={src.published_at} onChange={(e) => setSrc({ ...src, published_at: e.target.value })} />
              </div>
              <textarea placeholder="Relevant excerpt / notes" rows={2} value={src.excerpt} onChange={(e) => setSrc({ ...src, excerpt: e.target.value })} />
              <button className="btn primary sm">Add source</button>
            </form>
          )}
        </div>

        <div>
          <h3>Claims ({d.claims.length})</h3>
          {d.claims.map((c) => (
            <div className={`card claim ${c.status}`} key={c.id}>
              <div className="row">
                <span className={`badge ${c.status}`}>{c.status}</span>
                <span className="badge muted-badge">{c.claim_type}</span>
                <span className="muted small">#{c.id} · {c.origin === 'ai' ? 'AI-proposed' : 'human'} · conf {c.confidence.toFixed(2)}</span>
              </div>
              <div>{c.text}</div>
              {d.sources.length > 0 && (
                <div className="links">
                  {d.sources.map((s) => {
                    const cur = c.links.find((l) => l.source_id === s.id)?.stance ?? 'none'
                    return (
                      <label key={s.id} className="small">[{s.id}]
                        <select disabled={!editor} value={cur} onChange={(e) => setLink(c.id, c.links, s.id, e.target.value)}>
                          {STANCES.map((x) => <option key={x}>{x}</option>)}
                        </select>
                      </label>
                    )
                  })}
                </div>
              )}
              {editor && (
                <div className="actions">
                  {c.status === 'Supported' && <button className="btn sm" onClick={() => guard(async () => apply(await api<Dossier>(`/research/claims/${c.id}`, { method: 'PATCH', body: { status: 'Verified' } })))}>Mark verified</button>}
                  <button className="link small" onClick={() => guard(async () => apply(await api<Dossier>(`/research/claims/${c.id}`, { method: 'DELETE' })))}>Delete</button>
                </div>
              )}
            </div>
          ))}
          {editor && (
            <form className="card form" onSubmit={(e) => { e.preventDefault(); guard(async () => { apply(await api<Dossier>(`/research/${d.id}/claims`, { body: { text: newClaim } })); setNewClaim('') }) }}>
              <input placeholder="Add a claim to verify" value={newClaim} onChange={(e) => setNewClaim(e.target.value)} required minLength={3} />
              <button className="btn sm">Add claim</button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
