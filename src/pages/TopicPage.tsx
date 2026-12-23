import { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { api, canEdit } from '../api'
import { useAuth } from '../auth'
import { label } from '../labels'
import { CRITERIA, type Topic } from '../types'
import ResearchPanel from './ResearchPanel'
import ScriptPanel from './ScriptPanel'
import StoryboardPanel from './StoryboardPanel'
import VideoPanel from './VideoPanel'
import VisualsPanel from './VisualsPanel'

export default function TopicPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const editor = canEdit(user)
  const [sp, setSp] = useSearchParams()
  const tabParam = sp.get('tab')
  const tab = tabParam === 'script' || tabParam === 'storyboard' || tabParam === 'visuals' || tabParam === 'video' ? tabParam : 'research'
  const [t, setT] = useState<Topic | null>(null)
  const [err, setErr] = useState('')
  const [scores, setScores] = useState<Record<string, number>>({})

  const load = useCallback(() => {
    api<Topic>(`/topics/${id}`).then((x) => { setT(x); setScores(x.scores) }).catch((e) => setErr(e.message))
  }, [id])
  useEffect(load, [load])

  const saveScores = async () => {
    const x = await api<Topic>(`/topics/${id}/scores`, { method: 'PUT', body: { scores } })
    setT(x)
  }

  if (err) return <div className="error">{err}</div>
  if (!t) return <div className="muted">Loading…</div>

  return (
    <div>
      <Link to="/topics" className="muted">← Topics</Link>
      <div className="head">
        <h1>{t.title}</h1>
        <span className={`badge ${t.status}`}>{label(t.status)}</span>
      </div>
      <p className="muted">{t.pillar} · {t.summary}</p>
      {t.rationale && <p className="muted small">Why: {t.rationale}</p>}

      <details className="card">
        <summary>Score {t.total_score.toFixed(1)} / 100 — breakdown</summary>
        <div className="score-grid">
          {CRITERIA.map(([k, label]) => (
            <label key={k}>{label}
              <input type="number" min={0} max={10} step={0.5} disabled={!editor}
                value={scores[k] ?? 0} onChange={(e) => setScores({ ...scores, [k]: Number(e.target.value) })} />
            </label>
          ))}
        </div>
        {editor && <button className="btn sm" onClick={saveScores}>Save scores</button>}
      </details>

      <div className="tabs">
        <button className={tab === 'research' ? 'on' : ''} onClick={() => setSp({})}>Research</button>
        <button className={tab === 'script' ? 'on' : ''} onClick={() => setSp({ tab: 'script' })}>Script</button>
        <button className={tab === 'storyboard' ? 'on' : ''} onClick={() => setSp({ tab: 'storyboard' })}>Storyboard</button>
        <button className={tab === 'visuals' ? 'on' : ''} onClick={() => setSp({ tab: 'visuals' })}>Visuals</button>
        <button className={tab === 'video' ? 'on' : ''} onClick={() => setSp({ tab: 'video' })}>Video</button>
      </div>

      {tab === 'research' && <ResearchPanel topic={t} editor={editor} onTopicChange={load} />}
      {tab === 'script' && <ScriptPanel topic={t} editor={editor} onTopicChange={load} />}
      {tab === 'storyboard' && <StoryboardPanel topic={t} editor={editor} onTopicChange={load} />}
      {tab === 'visuals' && <VisualsPanel topic={t} editor={editor} />}
      {tab === 'video' && <VideoPanel topic={t} editor={editor} />}
    </div>
  )
}
