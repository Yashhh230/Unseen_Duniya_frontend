import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, waitJob } from '../api'
import { label } from '../labels'
import type { Claim, Dossier, SceneT, ScriptDoc, Storyboard, Topic } from '../types'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

function SceneCard({ sc, claims, editor, first, last, onSave, onMove, onAdd, onDelete }: {
  sc: SceneT; claims: Claim[]; editor: boolean; first: boolean; last: boolean
  onSave: (patch: Partial<SceneT>) => Promise<void>
  onMove: (d: number) => void; onAdd: () => void; onDelete: () => void
}) {
  const [d, setD] = useState(sc)
  const [types] = useState(['ai_image', 'ai_video', 'stock_footage', 'archive', 'graphic'])
  useEffect(() => setD(sc), [sc])
  const dirty = JSON.stringify(d) !== JSON.stringify(sc)
  const set = (p: Partial<SceneT>) => setD({ ...d, ...p })

  return (
    <div className={`card scene ${dirty ? 'dirty' : ''}`}>
      <div className="row">
        <b>#{sc.position}</b>
        <input value={d.heading} disabled={!editor} onChange={(e) => set({ heading: e.target.value })} lang="hi" placeholder="Heading" />
        <label className="inline small">sec
          <input type="number" min={1} max={120} value={d.duration_sec} disabled={!editor} style={{ width: 70 }}
            onChange={(e) => set({ duration_sec: Number(e.target.value) })} />
        </label>
        {editor && <>
          <button className="link" disabled={first} onClick={() => onMove(-1)}>↑</button>
          <button className="link" disabled={last} onClick={() => onMove(1)}>↓</button>
          <button className="link" onClick={onAdd} title="Add scene after">＋</button>
          <button className="link" onClick={onDelete}>✕</button>
        </>}
      </div>
      <textarea rows={3} value={d.narration_hi} disabled={!editor} lang="hi" placeholder="Hindi narration" onChange={(e) => set({ narration_hi: e.target.value })} />
      <textarea rows={2} value={d.visual_prompt} disabled={!editor} placeholder="Visual prompt (English, for the image/video model)" onChange={(e) => set({ visual_prompt: e.target.value })} />
      <div className="row">
        <input value={d.camera_movement} disabled={!editor} placeholder="Camera movement" onChange={(e) => set({ camera_movement: e.target.value })} />
        <input value={d.lighting} disabled={!editor} placeholder="Lighting" onChange={(e) => set({ lighting: e.target.value })} />
        <select value={d.asset_type} disabled={!editor} onChange={(e) => set({ asset_type: e.target.value })}>
          {types.map((t) => <option key={t}>{t}</option>)}
        </select>
      </div>
      <label className="small check">
        <input type="checkbox" disabled={!editor} checked={d.realistic_depiction} onChange={(e) => set({ realistic_depiction: e.target.checked })} />
        Realistic depiction of a real place, event or person (flag for disclosure review)
      </label>
      <details>
        <summary className="small">Source references ({d.claim_ids.length})</summary>
        {claims.map((c) => (
          <label key={c.id} className="small check">
            <input type="checkbox" disabled={!editor} checked={d.claim_ids.includes(c.id)}
              onChange={(e) => set({ claim_ids: e.target.checked ? [...d.claim_ids, c.id] : d.claim_ids.filter((x) => x !== c.id) })} />
            <span className={`badge ${c.status}`}>{label(c.status)}</span> #{c.id} {c.text}
          </label>
        ))}
      </details>
      {editor && dirty && (
        <div className="actions">
          <button className="btn primary sm" onClick={() => onSave({
            heading: d.heading, narration_hi: d.narration_hi, duration_sec: d.duration_sec, visual_prompt: d.visual_prompt,
            camera_movement: d.camera_movement, lighting: d.lighting, asset_type: d.asset_type,
            claim_ids: d.claim_ids, realistic_depiction: d.realistic_depiction,
          })}>Save scene</button>
          <button className="btn sm" onClick={() => setD(sc)}>Discard</button>
        </div>
      )}
    </div>
  )
}

export default function StoryboardPanel({ topic, editor, onTopicChange }: { topic: Topic; editor: boolean; onTopicChange: () => void }) {
  const [sb, setSb] = useState<Storyboard | null>(null)
  const [script, setScript] = useState<ScriptDoc | null>(null)
  const [claims, setClaims] = useState<Claim[]>([])
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    if (topic.script_id) api<ScriptDoc>(`/scripts/${topic.script_id}`).then(setScript).catch(() => {})
    if (topic.dossier_id) api<Dossier>(`/research/${topic.dossier_id}`).then((d) => setClaims(d.claims)).catch(() => {})
    try { setSb(await api<Storyboard>(`/storyboards/by-topic/${topic.id}`)) } catch { setSb(null) }
  }, [topic.id, topic.script_id, topic.dossier_id])
  useEffect(() => { load() }, [load])

  const run = async (fn: () => Promise<void>) => {
    setMsg('')
    try { await fn() } catch (e) {
      const extra = e instanceof ApiError && e.detail && typeof e.detail === 'object' && 'scene_positions' in e.detail
        ? ` (scenes: ${(e.detail as { scene_positions: number[] }).scene_positions.join(', ')})` : ''
      setMsg((e instanceof Error ? e.message : 'Failed') + extra)
    }
  }

  const generate = (replace: boolean) => run(async () => {
    if (replace && !window.confirm('Regenerating discards all current scenes, edits and any generated images. Continue?')) return
    setBusy(true)
    try {
      const r = await api<{ job_id: number }>('/storyboards/generate', { body: { script_id: topic.script_id, replace } })
      await waitJob(r.job_id)
      await load(); onTopicChange()
    } finally { setBusy(false) }
  })

  const apply = (x: Storyboard) => { setSb(x) }

  if (!sb) {
    const ok = script?.status === 'Approved'
    return (
      <div className="card">
        <p>No storyboard yet.</p>
        {msg && <div className="error">{msg}</div>}
        {!topic.script_id
          ? <p className="muted">Generate and approve a script first.</p>
          : !ok
            ? <p className="muted">Script status is <b>{script?.status ?? '…'}</b>. Approve it first; storyboards are built from the approved version.</p>
            : editor && <button className="btn primary" onClick={() => generate(false)} disabled={busy}>{busy ? 'Building scenes…' : 'Generate storyboard'}</button>}
      </div>
    )
  }

  const scriptTotal = script?.content?.total_est_seconds
  const move = (i: number, d: number) => run(async () => {
    const ids = sb.scenes.map((s) => s.id)
    ;[ids[i], ids[i + d]] = [ids[i + d], ids[i]]
    apply(await api<Storyboard>(`/storyboards/${sb.id}/reorder`, { body: { scene_ids: ids } }))
  })

  return (
    <div>
      <div className="head">
        <h2>Storyboard</h2>
        <span className={`badge ${sb.status}`}>{label(sb.status)}</span>
      </div>
      <div className="row muted small">
        <span>{sb.scenes.length} scenes</span>
        <span>Total {mmss(sb.total_duration_sec)}</span>
        {scriptTotal ? <span>Script est. {mmss(scriptTotal)}</span> : null}
        <span>Built from script v{sb.script_version}</span>
      </div>
      {sb.stale && (
        <div className="notice">
          The script changed after this storyboard was built (or is no longer approved). Re-approve the script, then regenerate. Approval is blocked until then.
        </div>
      )}
      {msg && <div className="error">{msg}</div>}

      {sb.scenes.map((sc, i) => (
        <SceneCard key={sc.id} sc={sc} claims={claims} editor={editor} first={i === 0} last={i === sb.scenes.length - 1}
          onSave={(p) => run(async () => apply(await api<Storyboard>(`/storyboards/scenes/${sc.id}`, { method: 'PUT', body: p })))}
          onMove={(d) => move(i, d)}
          onAdd={() => run(async () => apply(await api<Storyboard>(`/storyboards/${sb.id}/scenes?after_position=${sc.position}`, { method: 'POST' })))}
          onDelete={() => run(async () => apply(await api<Storyboard>(`/storyboards/scenes/${sc.id}`, { method: 'DELETE' })))} />
      ))}

      {editor && (
        <div className="card actions">
          <button className="btn" onClick={() => generate(true)} disabled={busy}>{busy ? 'Working…' : 'Regenerate (replaces scenes)'}</button>
          <span className="spacer" />
          {sb.status !== 'Approved' && (
            <button className="btn primary" disabled={sb.stale}
              onClick={() => run(async () => apply(await api<Storyboard>(`/storyboards/${sb.id}/approve`, { method: 'POST' })))}>
              Approve storyboard
            </button>
          )}
        </div>
      )}
    </div>
  )
}
