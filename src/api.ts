/** Backend origin, set at build time (VITE_API_URL). Empty in development, where Vite proxies /api. */
export const API_ORIGIN: string = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')

const TOKEN_KEY = 'du_token'
const USER_KEY = 'du_user'

export type Role = 'owner' | 'editor' | 'producer' | 'viewer'
export interface User { id: number; email: string; name: string; role: Role }

export const getToken = () => localStorage.getItem(TOKEN_KEY)
export const getStoredUser = (): User | null => {
  try { return JSON.parse(localStorage.getItem(USER_KEY) || 'null') } catch { return null }
}
export function storeSession(token: string | null, user: User | null) {
  if (token && user) {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(USER_KEY, JSON.stringify(user))
  } else {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }
}

export class ApiError extends Error {
  status: number
  detail: unknown
  constructor(status: number, message: string, detail: unknown) {
    super(message)
    this.status = status
    this.detail = detail
  }
}

function messageOf(detail: unknown): string {
  if (typeof detail === 'string') return detail
  if (detail && typeof detail === 'object' && 'message' in detail) return String((detail as { message: unknown }).message)
  if (Array.isArray(detail)) return detail.map((d) => d?.msg ?? JSON.stringify(d)).join('; ')
  return 'Request failed'
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = getToken()
  const res = await fetch(API_ORIGIN + '/api' + path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: {
      ...(opts.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  })
  if (res.status === 401 && token) {
    storeSession(null, null)
    window.location.assign('/login')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, messageOf(data?.detail), data?.detail)
  return data as T
}

export interface Job {
  id: number; kind: string; status: 'Queued' | 'Running' | 'Completed' | 'Failed'
  progress: number; attempts: number; result: Record<string, unknown>; error: string
  created_at: string; topic_id?: number | null; topic_title?: string | null
}

/** Poll a background job until it finishes. Throws if it fails. */
export async function waitJob(id: number, timeoutMs = 120_000): Promise<Job> {
  const start = Date.now()
  for (;;) {
    const j = await api<Job>(`/jobs/${id}`)
    if (j.status === 'Completed') return j
    if (j.status === 'Failed') throw new Error(j.error || 'Job failed')
    if (Date.now() - start > timeoutMs) throw new Error('Job timed out')
    await new Promise((r) => setTimeout(r, 700))
  }
}

export const canEdit = (u: User | null) => u?.role === 'owner' || u?.role === 'editor'

/** Fetch a protected file with the bearer token and return an object URL (so tokens never go in a URL). */
export async function fetchBlobUrl(path: string): Promise<string> {
  const token = getToken()
  const res = await fetch(API_ORIGIN + '/api' + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return URL.createObjectURL(await res.blob())
}
