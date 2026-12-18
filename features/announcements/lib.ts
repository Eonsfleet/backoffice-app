import type { Announcement, AnnouncementAudience, AnnouncementDraft, AnnouncementStatus, AnnouncementType, AnnouncementVisibility, MediaVariant, Placement } from './types'

export const TYPE_LABEL: Record<AnnouncementType, string> = {
  promotion: 'Promotion',
  product_announcement: 'Product announcement',
  operational_announcement: 'Operational announcement',
}
export const VISIBILITY_LABEL: Record<AnnouncementVisibility, string> = {
  public: 'Public',
  authenticated: 'Signed-in users',
  organization_specific: 'Organization',
}
export const STATUS_LABEL: Record<AnnouncementStatus, string> = {
  draft: 'Draft', scheduled: 'Scheduled', published: 'Published', expired: 'Expired', archived: 'Archived',
}
export const PLACEMENT_LABEL: Record<Placement, string> = {
  hero_banner: 'Hero banner', promotional_cards: 'Promotional cards', announcement_strip: 'Announcement strip',
}
export const VARIANT_LABEL: Record<MediaVariant, string> = {
  desktop: 'Desktop image', mobile: 'Mobile image', inline: 'Inline (in the message / video)', poster: 'Video poster',
}

export const isPrivate = (v: AnnouncementVisibility) => v !== 'public'

/** What each status allows, from the lifecycle in the contract. Metrics exist only once something was published. */
export function allowedActions(status: AnnouncementStatus) {
  return {
    edit: status !== 'archived',
    publish: status === 'draft',
    unschedule: status === 'scheduled',
    archive: status !== 'archived',
    copy: true,
    metrics: status === 'published' || status === 'expired' || status === 'archived',
  }
}

/** Lowercase, hyphenated, ASCII-only URL slug. */
export function slugify(value: string) {
  return value.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
}
export const isValidSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80

function isHttpUrl(value: string) {
  try { const u = new URL(value.trim()); return (u.protocol === 'https:' || u.protocol === 'http:') && !!u.hostname } catch { return false }
}
/** Link targets allowed inside rich text: http(s), mailto, tel, or a same-site path. Matches the sanitizer. */
export function isSafeLinkHref(value: string) {
  const v = value.trim()
  if (/^\/(?!\/)\S*$/.test(v)) return true
  if (/^(mailto|tel):\S+$/i.test(v)) return true
  return isHttpUrl(v)
}

export const audienceTargetCount = (a: AnnouncementAudience | null) => a ? a.role_ids.length + a.user_ids.length + a.cluster_ids.length : 0

export interface ValidationIssue { field: string; message: string }

/**
 * Mirrors the server's publication checks so problems show before a round trip.
 * A draft only needs a title. The server stays the authority and may still return 422.
 */
export function validateAnnouncement(d: Partial<AnnouncementDraft>, mode: 'draft' | 'publish', now = new Date()): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const add = (field: string, message: string) => issues.push({ field, message })

  if (!d.title?.trim()) add('title', 'Add a title.')
  if (mode === 'draft') return issues

  if (!d.summary?.trim()) add('summary', 'Add a short summary for cards and banners.')
  if (!d.body_html || !d.body_html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()) add('body_html', 'Write the main message.')
  if (d.type === 'operational_announcement' && d.visibility !== 'organization_specific') add('visibility', 'Operational announcements must be limited to one organization.')
  if (d.visibility === 'public' && d.requires_acknowledgement) add('requires_acknowledgement', 'Acknowledgement is only available for private announcements.')
  if (d.visibility !== 'public' && d.placements?.length) add('placements', 'Website placements are only available for public announcements.')

  if (d.visibility === 'organization_specific') {
    if (!d.organization_id) add('organization_id', 'Select the organization to target.')
    const a = d.audience
    if (!a) add('audience', 'Choose who in the organization should see this.')
    else if (a.mode === 'selected' && audienceTargetCount(a) === 0) add('audience', 'Select at least one role, user or cluster, or choose everyone.')
  }

  const start = d.publish_at ? new Date(d.publish_at) : null
  const end = d.expires_at ? new Date(d.expires_at) : null
  if (end && Number.isNaN(end.getTime())) add('expires_at', 'Expiry date is not valid.')
  else if (end && end <= now) add('expires_at', 'Expiry must be in the future.')
  else if (start && end && end <= start) add('expires_at', 'Expiry must be after the publish time.')
  return issues
}

/** Plain-text excerpt for cards when no summary was written. */
export function excerpt(html: string | null | undefined, max = 140) {
  const text = (html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/**
 * Request body for create/update. The API rejects `organization_id` and `audience` on
 * public/authenticated drafts and the acknowledgement flag on public ones, so they are
 * omitted rather than sent as null. Empty optional text is sent as null so it can be cleared.
 */
export function toPayload(d: AnnouncementDraft) {
  const orgSpecific = d.visibility === 'organization_specific'
  return {
    type: d.type,
    visibility: d.visibility,
    title: d.title.trim(),
    summary: d.summary.trim() || null,
    body_html: d.body_html.trim() || null,
    publish_at: d.publish_at,
    expires_at: d.expires_at,
    ...(isPrivate(d.visibility) ? { requires_acknowledgement: d.requires_acknowledgement } : {}),
    ...(orgSpecific ? { organization_id: d.organization_id, audience: d.audience } : {}),
  }
}

export const emptyDraft = (): AnnouncementDraft => ({
  type: 'product_announcement', visibility: 'public', title: '', summary: '', body_html: '', organization_id: null,
  audience: null, requires_acknowledgement: false, publish_at: null, expires_at: null, placements: [],
})

export const toDraft = (a: Announcement): AnnouncementDraft => ({
  type: a.type, visibility: a.visibility, title: a.title, summary: a.summary ?? '', body_html: a.body_html ?? '',
  organization_id: a.organization_id, audience: a.audience, requires_acknowledgement: a.requires_acknowledgement,
  publish_at: a.publish_at, expires_at: a.expires_at, placements: a.placements,
})

/** Client-side list filters (the list endpoint documents no filters). */
export function filterAnnouncements(list: Announcement[], f: { q: string; status: string; type: string; visibility: string }) {
  const q = f.q.trim().toLowerCase()
  return list.filter(a => (f.status === 'all' || a.status === f.status) && (f.type === 'all' || a.type === f.type)
    && (f.visibility === 'all' || a.visibility === f.visibility)
    && (!q || a.title.toLowerCase().includes(q) || (a.summary ?? '').toLowerCase().includes(q)))
}

export const MEDIA_LIMITS = {
  image: { types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 10 * 1024 * 1024, label: 'JPEG, PNG or WebP up to 10 MB' },
  video: { types: ['video/mp4', 'video/webm'], maxBytes: 18 * 1024 * 1024, label: 'MP4 or WebM up to 18 MB' },
} as const

/** Client-side media checks that mirror the API limits. Returns an error message or null. */
export function validateMediaFile(file: { type: string; size: number }, variant: MediaVariant, altText: string): string | null {
  const isImage = (MEDIA_LIMITS.image.types as readonly string[]).includes(file.type)
  const isVideo = (MEDIA_LIMITS.video.types as readonly string[]).includes(file.type)
  if (!isImage && !isVideo) return `That file type is not supported. Use ${MEDIA_LIMITS.image.label}, or ${MEDIA_LIMITS.video.label}.`
  const limit = isImage ? MEDIA_LIMITS.image : MEDIA_LIMITS.video
  if (file.size > limit.maxBytes) return `That file is too large. ${isImage ? 'Images' : 'Videos'} can be up to ${limit.maxBytes / 1024 / 1024} MB.`
  if (isVideo && variant !== 'inline') return 'Videos use the “inline” variant. Use “poster” for the video’s cover image.'
  if (isImage && !altText.trim() && variant !== 'poster') return 'Describe the image for readers who cannot see it (alt text).'
  return null
}

export const formatBytes = (n: number | null) => n == null ? '' : n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
export const pct = (part: number | null, whole: number | null) => part == null || !whole ? null : Math.round((part / whole) * 100)
