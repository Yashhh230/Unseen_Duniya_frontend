import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError, fetchBlobUrl, waitJob } from '../api'
import type { AssetList, AssetT, Storyboard, Topic } from '../types'

const ASPECTS = ['16:9', '9:16', '1:1']
const IMAGE_TYPES = ['ai_image', 'ai_video']

function AuthImage({ id, aspect }: { id: number; aspect: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let revoked = ''
    fetchBlobUrl(`/assets/${id}/file`).then((u) => { revoked = u; setUrl(u) }).catch(() => setUrl(''))
    return () => { if (revoked) URL.revokeObjectURL(revoked) }
  }, [id])
  const ratio = aspect.replace(':', ' / ')
  return url
    ? <img src={url} alt={`asset ${id}`} className="thumb" style={{ aspectRatio: ratio }} />
    : <div className="thumb ph" style={{ aspectRatio: ratio }} />
}

export default function VisualsPanel({ topic, editor }: { topic: Topic; editor: boolean }) {
  const [sb, setSb] = useState<Storyboard | null>(null)
  const [data, setData] = useState<AssetList | null>(null)
  const [aspect, setAspect] = useState('16:9')
  const [style, setStyle] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const loadAssets = useCallback(async (id: number) => {
    const d = await api<AssetList>(`/storyboards/${id}/assets`)
    setData(d)
    setStyle((s) => s || d.style_guide)
    return d
  }, [])

  const load = useCallback(async () => {
    try {
      const s = await api<Storyboard>(`/storyboards/by-topic/${topic.id}`)
      setSb(s)
      await loadAssets(s.id)
    } catch { setSb(null) }
  }, [topic.id, loadAssets])
  useEffect(() => { load() }, [load])

  // poll while anything is in flight
  const active = data?.assets.some((a) => a.status === 'Pending' || a.status === 'Generating')
  useEffect(() => {
    if (!active || !sb) return
    timer.current = window.setInterval(() => { loadAssets(sb.id).catch(() => {}) }, 1500)
    return () => window.clearInterval(timer.current)
  }, [active, sb, loadAssets])

  const run = async (fn: () => Promise<void>) => {
    setMsg('')
    try { await fn() } catch (e) {
      setMsg(e instanceof ApiError || e instanceof Error ? e.message : 'Failed')
    }
  }
  const queue = (path: string, body?: unknown) => run(async () => {
    setBusy(true)
    try {
      const r = await api<{ job_id: number }>(path, { method: 'POST', body })
      await loadAssets(sb!.id)
      await waitJob(r.job_id)
      await loadAssets(sb!.id)
    } finally { setBusy(false) }
  })

  if (!sb || !data) {
    return <div className="card"><p className="muted">Build and approve a storyboard first.</p></div>
  }

  const eligible = sb.scenes.filter((s) => IMAGE_TYPES.includes(s.asset_type))
  const missing = eligible.filter((s) => !data.assets.some((a) => a.scene_id === s.id && a.aspect_ratio === aspect && (a.status === 'Pending' || a.status === 'Generating' || (a.status === 'Ready' && a.selected))))
  const est = missing.length * data.est_cost_per_image
  const blocked = sb.status !== 'Approved' || sb.stale

  return (
    <div>
      {blocked && <div className="notice">{sb.stale ? 'Storyboard is stale.' : 'Storyboard is not approved.'} Approve it on the Storyboard tab before generating visuals.</div>}
      {msg && <div className="error">{msg}</div>}

      <div className="card">
        <div className="row">
          <span className="muted small">Provider: <b>{data.provider}</b></span>
          <span className="muted small">Month spend ${data.month_spend.toFixed(2)} / ${data.monthly_budget.toFixed(2)} (estimated)</span>
          <span className="spacer" />
          <label className="inline small">Aspect
            <select value={aspect} onChange={(e) => setAspect(e.target.value)}>{ASPECTS.map((a) => <option key={a}>{a}</option>)}</select>
          </label>
          {editor && (
            <button className="btn primary" disabled={busy || blocked || missing.length === 0}
              onClick={() => {
                if (window.confirm(`Generate ${missing.length} image(s) at ${aspect}? Estimated cost $${est.toFixed(2)}.`))
                  queue(`/storyboards/${sb.id}/generate-assets`, { aspect_ratio: aspect, only_missing: true })
              }}>
              {busy ? 'Generating…' : `Generate missing (${missing.length})`}
            </button>
          )}
        </div>
        <label>Style guide (added to every prompt for consistency)
          <textarea rows={2} value={style} disabled={!editor} onChange={(e) => setStyle(e.target.value)} />
        </label>
        {editor && style !== data.style_guide && (
          <button className="btn sm" onClick={() => run(async () => {
            await api(`/storyboards/${sb.id}/style`, { method: 'PUT', body: { style_guide: style } })
            await loadAssets(sb.id)
          })}>Save style guide</button>
        )}
        <div className="muted small">Consistency is best-effort: the same style text is applied to every scene, but image models can still vary.</div>
      </div>

      {sb.scenes.map((sc) => {
        const list = data.assets.filter((a) => a.scene_id === sc.id)
        const canImage = IMAGE_TYPES.includes(sc.asset_type)
        return (
          <div className="card" key={sc.id}>
            <div className="row">
              <b>#{sc.position} {sc.heading}</b>
              <span className="badge muted-badge">{sc.asset_type}</span>
              {sc.realistic_depiction && <span className="badge Researching">disclosure review</span>}
              <span className="spacer" />
              {editor && canImage && (
                <>
                  <button className="btn sm" disabled={busy || blocked} onClick={() => queue(`/scenes/${sc.id}/generate-assets`, { count: 1, aspect_ratio: aspect })}>+1 image</button>
                  <button className="btn sm" disabled={busy || blocked} onClick={() => queue(`/scenes/${sc.id}/generate-assets`, { count: 3, aspect_ratio: aspect })}>+3 options</button>
                </>
              )}
            </div>
            <div className="small muted">{sc.visual_prompt}</div>
            {!canImage && <div className="small muted">Asset type “{sc.asset_type}” is not generated here. Change it to ai_image in the storyboard to create images.</div>}
            <div className="thumbs">
              {list.map((a: AssetT) => (
                <div key={a.id} className={`asset ${a.selected ? 'sel' : ''}`}>
                  {a.status === 'Ready' ? <AuthImage id={a.id} aspect={a.aspect_ratio} />
                    : <div className="thumb ph" style={{ aspectRatio: a.aspect_ratio.replace(':', ' / ') }}>{a.status === 'Failed' ? '⚠' : '…'}</div>}
                  <div className="row small">
                    <span className={`badge ${a.status === 'Ready' ? 'Verified' : a.status}`}>{a.status}</span>
                    <span className="muted">{a.aspect_ratio}</span>
                    {a.parent_asset_id && <span className="muted" title={`variation of #${a.parent_asset_id}`}>↳</span>}
                    {a.cost_usd > 0 && <span className="muted">${a.cost_usd.toFixed(2)}</span>}
                  </div>
                  {a.error && <div className="error small">{a.error}</div>}
                  {a.provenance?.disclosure_review && <div className="small muted">Needs disclosure review</div>}
                  <div className="actions" title={a.full_prompt}>
                    {editor && a.status === 'Ready' && !a.selected && <button className="btn sm" onClick={() => run(async () => { await api(`/assets/${a.id}/select`, { method: 'POST' }); await loadAssets(sb.id) })}>Use</button>}
                    {a.selected && <span className="small" style={{ color: 'var(--gold)' }}>★ In use</span>}
                    {editor && a.status === 'Ready' && <button className="link small" onClick={() => queue(`/assets/${a.id}/variation`)}>Variation</button>}
                    {editor && a.status === 'Failed' && <button className="link small" onClick={() => queue(`/assets/${a.id}/retry`)}>Retry</button>}
                    {editor && a.status !== 'Generating' && <button className="link small" onClick={() => run(async () => { await api(`/assets/${a.id}`, { method: 'DELETE' }); await loadAssets(sb.id) })}>Delete</button>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}
