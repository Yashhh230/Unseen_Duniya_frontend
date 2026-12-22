import { useCallback, useEffect, useRef, useState } from 'react'
import { api, API_ORIGIN, ApiError, fetchBlobUrl, waitJob } from '../api'
import type { AssetList, Storyboard, Topic, VideoT, VoiceoverT } from '../types'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`

function AuthAudio({ id }: { id: number }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let u = ''
    fetchBlobUrl(`/voiceovers/${id}/file`).then((x) => { u = x; setUrl(x) }).catch(() => setUrl(''))
    return () => { if (u) URL.revokeObjectURL(u) }
  }, [id])
  return url ? <audio controls src={url} style={{ height: 32 }} /> : null
}

function Player({ video }: { video: VideoT }) {
  const [url, setUrl] = useState('')
  const [err, setErr] = useState('')
  const open = async () => {
    try { setUrl(API_ORIGIN + (await api<{ url: string }>(`/videos/${video.id}/play-url`, { method: 'POST' })).url) }catch (e) { setErr(e instanceof Error ? e.message : 'Failed') }
  }
  return (
    <div>
      {err && <div className="error">{err}</div>}
      {url
        ? <>
            <video controls src={url} style={{ width: '100%', maxHeight: 480, background: '#000', borderRadius: 8 }} />
            <div className="small"><a href={url + '&download=true'}>Download MP4</a> <span className="muted">(link expires in 10 min)</span></div>
          </>
        : <button className="btn sm" onClick={open}>▶ Play</button>}
    </div>
  )
}

export default function VideoPanel({ topic, editor }: { topic: Topic; editor: boolean }) {
  const [sb, setSb] = useState<Storyboard | null>(null)
  const [vos, setVos] = useState<VoiceoverT[]>([])
  const [videos, setVideos] = useState<VideoT[]>([])
  const [assets, setAssets] = useState<AssetList | null>(null)
  const [aspect, setAspect] = useState('16:9')
  const [quality, setQuality] = useState('draft')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const refresh = useCallback(async (id: number) => {
    const [v, vids, a] = await Promise.all([
      api<VoiceoverT[]>(`/storyboards/${id}/voiceovers`), api<VideoT[]>(`/storyboards/${id}/videos`), api<AssetList>(`/storyboards/${id}/assets`),
    ])
    setVos(v); setVideos(vids); setAssets(a)
  }, [])
  const load = useCallback(async () => {
    try { const s = await api<Storyboard>(`/storyboards/by-topic/${topic.id}`); setSb(s); await refresh(s.id) } catch { setSb(null) }
  }, [topic.id, refresh])
  useEffect(() => { load() }, [load])

  const active = vos.some((v) => v.status === 'Pending' || v.status === 'Generating') || videos.some((v) => v.status === 'Queued' || v.status === 'Rendering')
  useEffect(() => {
    if (!active || !sb) return
    timer.current = window.setInterval(() => { refresh(sb.id).catch(() => {}) }, 2000)
    return () => window.clearInterval(timer.current)
  }, [active, sb, refresh])

  if (!sb || !assets) return <div className="card"><p className="muted">Build and approve a storyboard, then generate its visuals first.</p></div>

  const run = async (fn: () => Promise<void>) => {
    setMsg(''); setBusy(true)
    try { await fn() } catch (e) {
      let m = e instanceof Error ? e.message : 'Failed'
      if (e instanceof ApiError && e.detail && typeof e.detail === 'object' && 'missing' in e.detail) {
        const miss = (e.detail as { missing: { scene: number; problems: string[] }[] }).missing
        m += ': ' + miss.slice(0, 6).map((x) => `scene ${x.scene} (${x.problems.join(', ')})`).join('; ')
      }
      setMsg(m)
    } finally { setBusy(false) }
  }
  const job = async (path: string, body?: unknown) => {
    const r = await api<{ job_id: number }>(path, { method: 'POST', body })
    await refresh(sb.id)
    await waitJob(r.job_id, 900_000)
    await refresh(sb.id)
  }

  const voById = new Map(vos.map((v) => [v.scene_id, v]))
  const needVoice = sb.scenes.filter((s) => { const v = voById.get(s.id); return !v || v.status !== 'Ready' || v.outdated }).length
  const noImage = sb.scenes.filter((s) => !assets.assets.some((a) => a.scene_id === s.id && a.aspect_ratio === aspect && a.selected && a.status === 'Ready')).length
  const blocked = sb.status !== 'Approved' || sb.stale
  const canRender = !blocked && needVoice === 0 && noImage === 0
  const totalSec = vos.reduce((a, v) => a + (v.status === 'Ready' ? v.duration_sec : 0), 0)

  return (
    <div>
      {blocked && <div className="notice">Storyboard is {sb.stale ? 'stale' : 'not approved'}. Approve it before making narration or video.</div>}
      {msg && <div className="error">{msg}</div>}

      <div className="card">
        <div className="head"><h3 style={{ margin: 0 }}>1. Narration</h3>
          {editor && <button className="btn primary" disabled={busy || blocked || needVoice === 0}
            onClick={() => run(() => job(`/storyboards/${sb.id}/voiceover`, { only_missing: true }))}>
            {busy ? 'Working…' : needVoice ? `Generate narration (${needVoice} scenes)` : 'Narration ready'}
          </button>}
        </div>
        <div className="muted small">Spoken length so far {mmss(totalSec)}. Voice provider: {vos[0]?.provider ?? '—'} {vos[0]?.voice && vos[0].voice !== 'none' ? `(${vos[0].voice})` : ''}. “mock” makes silent audio.</div>
        {sb.scenes.map((s) => {
          const v = voById.get(s.id)
          return (
            <div key={s.id} className="row small">
              <b>#{s.position}</b>
              <span className="muted" style={{ flex: 1, minWidth: 160 }}>{s.narration_hi.slice(0, 80)}</span>
              {v && <span className={`badge ${v.status === 'Ready' ? (v.outdated ? 'Researching' : 'Verified') : v.status}`}>{v.outdated ? 'outdated' : v.status}</span>}
              {v?.status === 'Ready' && <span className="muted">{v.duration_sec.toFixed(1)}s</span>}
              {v?.status === 'Ready' && <AuthAudio id={v.id} />}
              {v?.error && <span className="error small">{v.error}</span>}
              {editor && <button className="link small" disabled={busy || blocked} onClick={() => run(() => job(`/scenes/${s.id}/voiceover`))}>{v ? 'Redo' : 'Make'}</button>}
            </div>
          )
        })}
      </div>

      <div className="card">
        <div className="head"><h3 style={{ margin: 0 }}>2. Render video</h3></div>
        <div className="row">
          <label className="inline small">Aspect
            <select value={aspect} onChange={(e) => setAspect(e.target.value)}>{['16:9', '9:16', '1:1'].map((a) => <option key={a}>{a}</option>)}</select>
          </label>
          <label className="inline small">Quality
            <select value={quality} onChange={(e) => setQuality(e.target.value)}>
              <option value="draft">Draft (half size, fast)</option><option value="full">Full (1080p, 30 fps)</option>
            </select>
          </label>
          {editor && <button className="btn primary" disabled={busy || !canRender}
            onClick={() => run(() => job('/videos/render', { storyboard_id: sb.id, aspect_ratio: aspect, quality }))}>
            {busy ? 'Rendering…' : 'Render video'}
          </button>}
        </div>
        {!canRender && !blocked && (
          <div className="muted small">Not ready: {needVoice > 0 && `${needVoice} scene(s) need narration. `}{noImage > 0 && `${noImage} scene(s) have no selected ${aspect} image (Visuals tab).`}</div>
        )}
        <div className="muted small">Each scene: the chosen image with a slow zoom, its narration, and burned-in Hindi captions. Rendering runs in the background.</div>
      </div>

      {videos.map((v) => (
        <div className="card" key={v.id}>
          <div className="row">
            <b>Video #{v.id}</b>
            <span className={`badge ${v.status === 'Ready' ? 'Verified' : v.status}`}>{v.status}</span>
            <span className="muted small">{v.aspect_ratio} · {v.quality}{v.width ? ` · ${v.width}×${v.height}@${v.fps}` : ''}{v.duration_sec ? ` · ${mmss(v.duration_sec)}` : ''}{v.size_bytes ? ` · ${(v.size_bytes / 1e6).toFixed(1)} MB` : ''} · script v{v.script_version}</span>
          </div>
          {v.error && <div className="error small">{v.error}</div>}
          {v.status === 'Ready' && (
            <>
              <div className="small muted">
                QA: {[['Duration matches', v.qa.duration_ok], ['H.264 video', v.qa.has_video_h264], ['AAC audio', v.qa.has_audio_aac], ['File size', v.qa.size_ok]].map(([k, ok]) => `${ok ? '✓' : '✗'} ${k}`).join('  ')}
                {v.qa.captions_font && v.qa.captions_font !== 'found' ? `  ⚠ captions font ${v.qa.captions_font}` : ''}
              </div>
              <Player video={v} />
            </>
          )}
        </div>
      ))}
    </div>
  )
}
