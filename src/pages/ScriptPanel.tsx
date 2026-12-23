import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, waitJob } from '../api'
import { label } from '../labels'
import type { Dossier, ScriptContent, ScriptDoc, Section, Topic } from '../types'

const est = (t: string) => Math.max(1, Math.round(t.trim().split(/\s+/).filter(Boolean).length / 2.2))
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const emptySection = (): Section => ({ heading: '', narration_hi: '', visual_cue: '', audio_cue: '', est_seconds: 1, claim_ids: [] })

export default function ScriptPanel({ topic, editor, onTopicChange }: { topic: Topic; editor: boolean; onTopicChange: () => void }) {
  const [doc, setDoc] = useState<ScriptDoc | null>(null)
  const [draft, setDraft] = useState<ScriptContent | null>(null)
  const [dossier, setDossier] = useState<Dossier | null>(null)
  const [dirty, setDirty] = useState(false)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')
  const [problems, setProblems] = useState<{ claim_id: number; reason: string; text?: string }[]>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const s = await api<ScriptDoc>(`/scripts/by-topic/${topic.id}`)
      setDoc(s); setDraft(s.content); setDirty(false)
    } catch { setDoc(null); setDraft(null) }
    if (topic.dossier_id) api<Dossier>(`/research/${topic.dossier_id}`).then(setDossier).catch(() => {})
  }, [topic.id, topic.dossier_id])
  useEffect(() => { load() }, [load])

  const run = async (fn: () => Promise<void>) => {
    setMsg(''); setProblems([]); setBusy(true)
    try { await fn() } catch (e) {
      if (e instanceof ApiError && e.detail && typeof e.detail === 'object' && 'problems' in e.detail) {
        setProblems((e.detail as { problems: typeof problems }).problems)
      }
      setMsg(e instanceof Error ? e.message : 'Failed')
    } finally { setBusy(false) }
  }

  const generate = () => run(async () => {
    const r = await api<{ job_id: number }>('/scripts/generate', { body: { topic_id: topic.id } })
    await waitJob(r.job_id)
    await load(); onTopicChange()
  })

  const save = () => run(async () => {
    const s = await api<ScriptDoc>(`/scripts/${doc!.id}`, { method: 'PUT', body: { content: draft, note } })
    setDoc(s); setDraft(s.content); setDirty(false); setNote('')
  })

  const act = (path: string) => run(async () => {
    if (dirty) throw new Error('Save your edits first')
    const s = await api<ScriptDoc>(`/scripts/${doc!.id}/${path}`, { method: 'POST' })
    setDoc(s); setDraft(s.content)
  })

  const openVersion = (n: number) => run(async () => {
    const s = await api<ScriptDoc>(`/scripts/${doc!.id}?version=${n}`)
    setDraft(s.content); setDirty(n !== doc!.current_version)
    setDoc({ ...doc!, viewing_version: n })
  })

  const edit = (c: ScriptContent) => { setDraft(c); setDirty(true) }
  const setSec = (i: number, p: Partial<Section>) =>
    edit({ ...draft!, sections: draft!.sections.map((s, j) => (j === i ? { ...s, ...p } : s)) })
  const move = (i: number, d: number) => {
    const a = [...draft!.sections]; const j = i + d
    if (j < 0 || j >= a.length) return
    ;[a[i], a[j]] = [a[j], a[i]]
    edit({ ...draft!, sections: a })
  }

  if (!doc || !draft) {
    const usable = dossier?.claims.filter((c) => c.status === 'Supported' || c.status === 'Verified').length ?? 0
    return (
      <div className="card">
        <p>No script yet.</p>
        {msg && <div className="error">{msg}</div>}
        <p className="muted">Scripts are generated only from claims backed by sources. Usable claims now: <b>{usable}</b>.</p>
        {editor && <button className="btn primary" onClick={generate} disabled={busy || usable === 0}>{busy ? 'Generating…' : 'Generate Hindi script'}</button>}
      </div>
    )
  }

  const total = est(draft.hook) * (draft.hook ? 1 : 0) + draft.sections.reduce((a, s) => a + est(s.narration_hi), 0)
  const claims = dossier?.claims ?? []
  const viewingOld = doc.viewing_version !== null && doc.viewing_version !== doc.current_version
  const locked = doc.status === 'Approved'

  return (
    <div>
      <div className="head">
        <h2>{doc.title}</h2>
        <span className={`badge ${doc.status}`}>{label(doc.status)}</span>
      </div>
      <div className="row">
        <label className="small">Version
          <select value={doc.viewing_version ?? doc.current_version} onChange={(e) => openVersion(Number(e.target.value))}>
            {doc.versions.map((v) => <option key={v.version_no} value={v.version_no}>v{v.version_no} · {v.source}{v.note ? ` · ${v.note}` : ''}</option>)}
          </select>
        </label>
        <span className="muted small">Est. runtime {mmss(total)} {total < 480 || total > 900 ? '(target 8–15 min)' : ''}</span>
        {doc.approved_version && <span className="muted small">Approved: v{doc.approved_version}</span>}
      </div>
      {viewingOld && <div className="notice">Viewing v{doc.viewing_version}. Saving creates a new version from it.</div>}
      {msg && <div className="error">{msg}</div>}
      {problems.length > 0 && (
        <div className="error">
          {problems.map((p) => <div key={p.claim_id}>Claim #{p.claim_id}: {p.reason}{p.text ? ` — ${p.text}` : ''}</div>)}
        </div>
      )}

      <div className="card">
        <label>Hook<textarea rows={2} value={draft.hook} disabled={!editor} onChange={(e) => edit({ ...draft, hook: e.target.value })} lang="hi" /></label>
      </div>

      {draft.sections.map((s, i) => (
        <div className="card section" key={i}>
          <div className="row">
            <b>{i + 1}.</b>
            <input value={s.heading} disabled={!editor} placeholder="Heading" onChange={(e) => setSec(i, { heading: e.target.value })} lang="hi" />
            <span className="muted small">~{est(s.narration_hi)}s</span>
            {editor && <>
              <button className="link" onClick={() => move(i, -1)}>↑</button>
              <button className="link" onClick={() => move(i, 1)}>↓</button>
              <button className="link" onClick={() => edit({ ...draft, sections: draft.sections.filter((_, j) => j !== i) })}>✕</button>
            </>}
          </div>
          <textarea rows={4} value={s.narration_hi} disabled={!editor} placeholder="Hindi narration" onChange={(e) => setSec(i, { narration_hi: e.target.value })} lang="hi" />
          <div className="row">
            <input value={s.visual_cue} disabled={!editor} placeholder="Visual cue" onChange={(e) => setSec(i, { visual_cue: e.target.value })} />
            <input value={s.audio_cue} disabled={!editor} placeholder="Audio cue" onChange={(e) => setSec(i, { audio_cue: e.target.value })} />
          </div>
          <details>
            <summary className="small">Sources / claims cited ({s.claim_ids.length})</summary>
            {claims.length === 0 && <div className="muted small">No claims loaded.</div>}
            {claims.map((c) => (
              <label key={c.id} className="small check">
                <input type="checkbox" disabled={!editor} checked={s.claim_ids.includes(c.id)}
                  onChange={(e) => setSec(i, { claim_ids: e.target.checked ? [...s.claim_ids, c.id] : s.claim_ids.filter((x) => x !== c.id) })} />
                <span className={`badge ${c.status}`}>{label(c.status)}</span> #{c.id} {c.text}
              </label>
            ))}
          </details>
        </div>
      ))}

      {editor && (
        <div className="card actions">
          <button className="btn" onClick={() => edit({ ...draft, sections: [...draft.sections, emptySection()] })}>+ Section</button>
          <input placeholder="Version note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn primary" onClick={save} disabled={busy || !dirty}>Save as new version</button>
          <button className="btn" onClick={generate} disabled={busy}>Regenerate with AI (new version)</button>
          <span className="spacer" />
          {doc.status === 'Draft' && <button className="btn" onClick={() => act('submit')} disabled={busy}>Submit for approval</button>}
          {!locked && <button className="btn primary" onClick={() => act('approve')} disabled={busy}>Approve</button>}
          {doc.status !== 'Draft' && <button className="btn" onClick={() => act('reject')} disabled={busy}>{locked ? 'Revoke approval' : 'Send back'}</button>}
        </div>
      )}
    </div>
  )
}
