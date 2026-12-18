/**
 * Announcements & Promotions (EA-95) — back-office contract, per the backend API doc.
 *
 * Super-admin endpoints live under `/admin/announcements`. Values below are the exact
 * strings the API accepts and returns. Response *field names* for nested objects
 * (page, media, audience) are normalized in `api.ts`, which tolerates small differences.
 */
export const ANNOUNCEMENT_TYPES = ['promotion', 'product_announcement', 'operational_announcement'] as const
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number]

export const ANNOUNCEMENT_VISIBILITIES = ['public', 'authenticated', 'organization_specific'] as const
export type AnnouncementVisibility = (typeof ANNOUNCEMENT_VISIBILITIES)[number]

/** Response only: lifecycle actions and the scheduler change it. */
export const ANNOUNCEMENT_STATUSES = ['draft', 'scheduled', 'published', 'expired', 'archived'] as const
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number]

export const PLACEMENTS = ['hero_banner', 'promotional_cards', 'announcement_strip'] as const
export type Placement = (typeof PLACEMENTS)[number]

export const MEDIA_VARIANTS = ['desktop', 'mobile', 'inline', 'poster'] as const
export type MediaVariant = (typeof MEDIA_VARIANTS)[number]

export const CTA_LABELS = ['Learn More', 'Read More', 'View Details', 'Get Started'] as const

export interface AnnouncementPlacement { placement: Placement; display_order: number; is_featured: boolean }

export interface MediaItem {
  id: string
  kind: 'image' | 'video' | null
  variant: MediaVariant | null
  alt_text: string | null
  mime_type: string | null
  size_bytes: number | null
  filename: string | null
}

/** An information page attached to an announcement (the CTA target). */
export interface InfoPage {
  id: string
  title: string
  slug: string
  status: 'draft' | 'published'
  visibility: AnnouncementVisibility | null
  body_html: string | null
  cta_label: string | null
  media: MediaItem[]
}

/** `all` cannot carry IDs; `selected` needs at least one target at publication. */
export interface AnnouncementAudience {
  mode: 'all' | 'selected'
  role_ids: number[]
  user_ids: number[]
  cluster_ids: number[]
}

export interface Announcement {
  id: string
  type: AnnouncementType
  visibility: AnnouncementVisibility
  status: AnnouncementStatus
  title: string
  summary: string | null
  /** Sanitized HTML (the server sanitizes on write). */
  body_html: string | null
  organization_id: string | number | null
  organization_name: string | null
  audience: AnnouncementAudience | null
  requires_acknowledgement: boolean
  placements: AnnouncementPlacement[]
  media: MediaItem[]
  page: InfoPage | null
  cta_label: string | null
  publish_at: string | null
  published_at: string | null
  expires_at: string | null
  /** Set when a scheduled publication failed its re-check and went back to draft. */
  publication_error: string | null
  created_at: string | null
  updated_at: string | null
}

/** What the editor holds. Placements are saved through their own endpoint. */
export interface AnnouncementDraft {
  type: AnnouncementType
  visibility: AnnouncementVisibility
  title: string
  summary: string
  body_html: string
  organization_id: string | number | null
  audience: AnnouncementAudience | null
  requires_acknowledgement: boolean
  publish_at: string | null
  expires_at: string | null
  placements: AnnouncementPlacement[]
}

export interface AnnouncementFilters { q?: string; status?: string; type?: string; visibility?: string }

export interface EngagementMetrics {
  snapshot_available: boolean
  recipient_snapshot_at: string | null
  intended_recipient_count: number | null
  read_count: number | null
  unread_count: number | null
  acknowledgement_count: number | null
  outstanding_acknowledgement_count: number | null
  in_app_attempt_count: number | null
  in_app_delivered_recipient_count: number | null
  in_app_failed_attempt_count: number | null
  in_app_pending_attempt_count: number | null
  in_app_skipped_attempt_count: number | null
  push_attempt_count: number | null
  push_accepted_recipient_count: number | null
  push_failed_attempt_count: number | null
  push_token_expired_count: number | null
  push_pending_attempt_count: number | null
  push_skipped_attempt_count: number | null
}

export interface PerformanceMetrics {
  impressions: number
  detail_views: number
  cta_clicks: number
  identified_impressions: number
  /** null when no impression carried a visitor id. */
  unique_reach: number | null
}
