import type { Announcement, AnnouncementInput, AnnouncementStatus, AnnouncementType, AnnouncementVisibility, Placement } from './types'

export const TYPE_LABEL: Record<AnnouncementType, string> = {
  promotion: 'Promotion',
  product_announcement: 'Product announcement',
  operational_announcement: 'Operational announcement',
}
export const VISIBILITY_LABEL: Record<AnnouncementVisibility, string> = {
  public: 'Public',
  authenticated: 'Signed-in users',
  organisation: 'Organisation',
}
export const STATUS_LABEL: Record<AnnouncementStatus, string> = {
  draft: 'Draft', scheduled: 'Scheduled', published: 'Published', expired: 'Expired', archived: 'Archived',
}
export const PLACEMENT_LABEL: Record<Placement, string> = {
  hero_banner: 'Hero banner', promo_cards: 'Promotional cards', announcement_strip: 'Announcement strip',
}

/** Actions each status allows. Mirrors the lifecycle in the spec (4.1). */
export function allowedActions(status: AnnouncementStatus) {
  return {
    edit: status !== 'archived',
    publish: status === 'draft' || status === 'scheduled',
    archive: status !== 'archived',
    duplicate: true,
  }
}

/** Lowercase, hyphenated, ASCII-only URL slug. */
export function slugify(value: string) {
  return value.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
}

export const isValidSlug = (value: string) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value.length <= 80

/** External links must be absolute https (or http) URLs. Blocks javascript:, data:, etc. */
export function isSafeExternalUrl(value: string) {
  try {
    const url = new URL(value.trim())
    return (url.protocol === 'https:' || url.protocol === 'http:') && !!url.hostname
  } catch { return false }
}

/** Link targets allowed inside rich text: http(s), mailto, tel, or a same-site path. Matches the sanitizer. */
export function isSafeLinkHref(value: string) {
  const v = value.trim()
  if (/^\/(?!\/)\S*$/.test(v)) return true
  if (/^(mailto|tel):\S+$/i.test(v)) return true
  return isSafeExternalUrl(v)
}

export interface ValidationIssue { field: string; message: string }

/**
 * What is missing before this can be saved as a draft (title only) or published.
 * Public content needs a placement; organisation content needs an organisation.
 */
export function validateAnnouncement(input: Partial<AnnouncementInput>, mode: 'draft' | 'publish', now = new Date()): ValidationIssue[] {
  const issues: ValidationIssue[] = []
  const add = (field: string, message: string) => issues.push({ field, message })

  if (!input.title?.trim()) add('title', 'Add a title.')
  if (mode === 'draft') return issues

  if (!input.type) add('type', 'Choose an announcement type.')
  if (!input.summary?.trim()) add('summary', 'Add a short summary for cards and banners.')
  if (!input.body || !input.body.replace(/<[^>]*>/g, '').trim()) add('body', 'Write the main message.')
  if (!input.visibility) add('visibility', 'Choose who can see this.')

  if (input.visibility === 'public' && !input.placements?.length) add('placements', 'Choose at least one website placement for a public announcement.')
  if (input.visibility !== 'public' && input.placements?.length) add('placements', 'Website placements are only available for public announcements.')
  if (input.visibility === 'organisation' && !input.audience?.organisation_id) add('audience', 'Select the organisation to target.')
  if (input.type === 'operational_announcement' && input.visibility === 'public') add('visibility', 'Operational announcements cannot be public.')
  if (input.requires_acknowledgement && input.visibility === 'public') add('requires_acknowledgement', 'Acknowledgement is only available for private announcements.')

  const cta = input.cta
  if (cta && cta.destination.kind !== 'none') {
    if (!cta.label?.trim()) add('cta', 'Choose a button label.')
    if (cta.destination.kind === 'page' && !cta.destination.page_id) add('cta', 'Select a page or create a new one.')
    if (cta.destination.kind === 'external' && !isSafeExternalUrl(cta.destination.url)) add('cta', 'Enter a valid http(s) link.')
  }

  const start = input.publish_at ? new Date(input.publish_at) : null
  const end = input.expires_at ? new Date(input.expires_at) : null
  if (end && Number.isNaN(end.getTime())) add('expires_at', 'Expiry date is not valid.')
  else if (end && end <= now) add('expires_at', 'Expiry must be in the future.')
  if (start && end && end <= start) add('expires_at', 'Expiry must be after the publish time.')

  for (const p of input.placements ?? []) {
    if (p.starts_at && p.ends_at && new Date(p.ends_at) <= new Date(p.starts_at)) add('placements', `${PLACEMENT_LABEL[p.placement]}: end must be after start.`)
  }
  return issues
}

/** Plain-text excerpt for cards when no summary was written. */
export function excerpt(html: string | null | undefined, max = 140) {
  const text = (html ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

export function isLive(a: Pick<Announcement, 'status' | 'publish_at' | 'expires_at'>, now = new Date()) {
  if (a.status !== 'published') return false
  if (a.publish_at && new Date(a.publish_at) > now) return false
  if (a.expires_at && new Date(a.expires_at) <= now) return false
  return true
}
