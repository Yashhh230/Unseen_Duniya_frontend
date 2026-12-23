import type { Topic } from './types'

/** "WaitingForApproval" -> "Waiting for approval". The API values stay unchanged. */
export const label = (s: string) => s.replace(/([a-z])([A-Z])/g, (_, a: string, b: string) => `${a} ${b.toLowerCase()}`)

export const topicLink = (id: number, tab: string) => `/topics/${id}${tab === 'research' ? '' : `?tab=${tab}`}`

/** The one thing to do next for a topic that is past selection. */
export function nextStep(t: Topic): { text: string; tab: string } | null {
  if (t.status === 'Rejected' || t.status === 'Archived') return null
  if (t.script_status === 'Approved') {
    return t.storyboard_id ? { text: 'Open video', tab: 'video' } : { text: 'Create storyboard', tab: 'storyboard' }
  }
  if (t.script_status === 'WaitingForApproval') return { text: 'Review script', tab: 'script' }
  if (t.script_status) return { text: 'Edit script', tab: 'script' }
  if (t.status === 'ResearchCompleted') return { text: 'Generate script', tab: 'script' }
  if (t.status === 'Researching') return { text: 'Open research', tab: 'research' }
  if (t.status === 'Selected') return { text: 'Start research', tab: 'research' }
  return null
}
