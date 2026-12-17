/**
 * Announcements & Promotions (EA-95) — frontend contract.
 *
 * The backend (EA-97) has not published its contract yet. These types are the
 * shape this app expects; `api.ts` normalizes defensively so small differences
 * (missing keys, envelope shape) degrade instead of crashing. Adjust here once
 * the real contract lands.
 */
export const ANNOUNCEMENT_TYPES = ['promotion', 'product_announcement', 'operational_announcement'] as const
export type AnnouncementType = (typeof ANNOUNCEMENT_TYPES)[number]

export const ANNOUNCEMENT_VISIBILITIES = ['public', 'authenticated', 'organisation'] as const
export type AnnouncementVisibility = (typeof ANNOUNCEMENT_VISIBILITIES)[number]

export const ANNOUNCEMENT_STATUSES = ['draft', 'scheduled', 'published', 'expired', 'archived'] as const
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number]

export const PLACEMENTS = ['hero_banner', 'promo_cards', 'announcement_strip'] as const
export type Placement = (typeof PLACEMENTS)[number]

export const CTA_LABELS = ['Learn More', 'Read More', 'View Details', 'Get Started'] as const

/** Where the CTA leads. A page is referenced by id, never by a typed URL. */
export type CtaDestination =
  | { kind: 'none' }
  | { kind: 'page'; page_id: string; title: string | null; url: string | null }
  | { kind: 'external'; url: string }

export interface AnnouncementCta {
  label: string
  destination: CtaDestination
}

export interface AnnouncementPlacement {
  placement: Placement
  display_order: number
  featured: boolean
  starts_at: string | null
  ends_at: string | null
}

export interface AnnouncementMedia {
  id: string
  kind: 'image' | 'video'
  variant: 'desktop' | 'mobile' | 'poster' | 'video'
  key: string
  url: string | null
  alt_text: string | null
}

export interface AnnouncementAudience {
  /** all_authenticated | organisation | roles | users | fleet_groups */
  scope: 'all_authenticated' | 'organisation' | 'roles' | 'users' | 'fleet_groups'
  organisation_id: string | null
  roles: string[]
  user_ids: string[]
  fleet_group_ids: string[]
}

export interface Announcement {
  id: string
  slug: string
  type: AnnouncementType
  visibility: AnnouncementVisibility
  status: AnnouncementStatus
  title: string
  summary: string | null
  /** Sanitized HTML from the rich-text editor. */
  body: string | null
  cta: AnnouncementCta | null
  media: AnnouncementMedia[]
  placements: AnnouncementPlacement[]
  audience: AnnouncementAudience | null
  requires_acknowledgement: boolean
  organisation_name: string | null
  publish_at: string | null
  expires_at: string | null
  created_at: string | null
  updated_at: string | null
}

export interface AnnouncementFilters {
  page?: number
  per_page?: number
  q?: string
  status?: string
  type?: string
  visibility?: string
}

/** Writable fields sent on create / update. */
export type AnnouncementInput = Omit<Announcement, 'id' | 'slug' | 'status' | 'media' | 'organisation_name' | 'created_at' | 'updated_at'> & {
  media_ids?: string[]
}
