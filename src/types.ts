export const PILLARS = ['Hidden systems', 'Forgotten history', 'Science explained', 'Engineering & failures', 'Future worlds']
export const TOPIC_STATUSES = ['Discovered', 'Shortlisted', 'Selected', 'Researching', 'ResearchCompleted', 'Rejected', 'Archived']
export const CRITERIA: [string, string][] = [
  ['audience_interest', 'Audience interest'],
  ['storytelling', 'Storytelling'],
  ['originality', 'Originality'],
  ['visual_potential', 'Visual potential'],
  ['research_availability', 'Research availability'],
  ['evergreen', 'Evergreen / fresh'],
]

export interface Topic {
  id: number; title: string; pillar: string; summary: string; rationale: string
  scores: Record<string, number>; total_score: number; status: string
  discovery_meta: Record<string, unknown>; dossier_id: number | null; script_id: number | null; storyboard_id: number | null
  script_status?: string | null
  research?: { sources: number; claims: number; supported: number; verified: number } | null
}

export interface Source {
  id: number; title: string; url: string; publisher: string; published_at: string
  retrieved_at: string; excerpt: string; notes: string
}
export interface ClaimLink { source_id: number; stance: 'supports' | 'contradicts'; note: string }
export interface Claim {
  id: number; text: string; claim_type: string; status: string; confidence: number
  origin: string; notes: string; links: ClaimLink[]
}
export interface Dossier {
  id: number; topic_id: number; topic_title: string; status: string
  sources: Source[]; claims: Claim[]; counts: Record<string, number>
}

export interface Section {
  heading: string; narration_hi: string; visual_cue: string; audio_cue: string
  est_seconds: number; claim_ids: number[]
}
export interface ScriptContent { hook: string; sections: Section[]; total_est_seconds?: number }
export interface ScriptDoc {
  id: number; topic_id: number; topic_title: string; title: string; status: string
  current_version: number; approved_version: number | null; viewing_version: number | null
  content: ScriptContent | null
  versions: { version_no: number; source: string; note: string; created_at: string }[]
  claims: Record<string, { text: string; status: string; claim_type: string }>
}

export interface SceneT {
  id: number; position: number; heading: string; narration_hi: string; duration_sec: number
  visual_prompt: string; camera_movement: string; lighting: string; asset_type: string
  claim_ids: number[]; realistic_depiction: boolean; notes: string
}
export interface Storyboard {
  id: number; script_id: number; topic_id: number; topic_title: string; script_version: number
  stale: boolean; status: string; total_duration_sec: number; scenes: SceneT[]
  claims: Record<string, { text: string; status: string }>; asset_types: string[]
}

export interface AssetT {
  id: number; scene_id: number; parent_asset_id: number | null; status: string; prompt: string; full_prompt: string
  aspect_ratio: string; provider: string; model: string; width: number; height: number; selected: boolean
  cost_usd: number; error: string; provenance: { disclosure_review?: boolean; generator?: string }
}
export interface AssetList {
  style_guide: string; provider: string; est_cost_per_image: number; month_spend: number; monthly_budget: number
  assets: AssetT[]
}

export interface VoiceoverT {
  id: number; scene_id: number; status: string; provider: string; model: string; voice: string
  duration_sec: number; error: string; outdated: boolean
}
export interface VideoT {
  id: number; storyboard_id: number; aspect_ratio: string; quality: string; status: string
  width: number; height: number; fps: number; duration_sec: number; size_bytes: number; script_version: number
  qa: { duration_ok?: boolean; has_video_h264?: boolean; has_audio_aac?: boolean; size_ok?: boolean; captions_font?: string }
  error: string; created_at: string
}
