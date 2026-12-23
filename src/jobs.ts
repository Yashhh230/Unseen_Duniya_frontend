import type { Job } from './api'
import { topicLink } from './labels'

// [completed, anything else], and the topic tab where the job can be run again
const KINDS: Record<string, [string, string, string]> = {
  'topic.discover': ['Found new topics', 'Finding new topics', ''],
  'research.propose_claims': ['Suggested claims', 'Suggesting claims', 'research'],
  'script.generate': ['Wrote a script', 'Writing a script', 'script'],
  'storyboard.generate': ['Built a storyboard', 'Building a storyboard', 'storyboard'],
  'asset.image': ['Made an image', 'Making an image', 'visuals'],
  'asset.image_batch': ['Made scene images', 'Making scene images', 'visuals'],
  'voiceover.generate': ['Recorded the voiceover', 'Recording the voiceover', 'video'],
  'video.render': ['Rendered a video', 'Rendering a video', 'video'],
}

export function jobTitle(j: Job): string {
  if (j.kind === 'topic.discover' && j.status === 'Completed' && typeof j.result?.created === 'number') {
    return `Found ${j.result.created} new ${j.result.created === 1 ? 'topic' : 'topics'}`
  }
  const k = KINDS[j.kind]
  return k ? k[j.status === 'Completed' ? 0 : 1] : j.kind
}

export function jobLink(j: Job): string | null {
  if (j.kind === 'topic.discover') return '/topics'
  const k = KINDS[j.kind]
  return j.topic_id && k ? topicLink(j.topic_id, k[2]) : null
}

/** SQLite returns UTC times without a zone; without the "Z" the browser would read them as local. */
export function when(iso: string): string {
  const utc = /(Z|[+-]\d\d:?\d\d)$/.test(iso) ? iso : iso + 'Z'
  return new Date(utc).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}
