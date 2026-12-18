import { api } from '@/lib/api/client'
import { normalizePaginated } from '@/lib/api/utils'
import {
  ANNOUNCEMENT_STATUSES, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES, MEDIA_VARIANTS, PLACEMENTS,
  type Announcement, type AnnouncementAudience, type AnnouncementDraft, type AnnouncementPlacement,
  type EngagementMetrics, type InfoPage, type MediaItem, type MediaVariant, type PerformanceMetrics,
} from './types'
import { toPayload } from './lib'

const BASE = '/admin/announcements'

type Obj = Record<string, unknown>
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {})
const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list as readonly string[]).includes(v as string) ? (v as T) : fallback
const ids = (v: unknown) => (Array.isArray(v) ? v.map(Number).filter(Number.isFinite) : [])
/** `{ id, attributes }` envelopes are flattened; plain objects pass through. */
const flat = (raw: unknown): Obj => { const r = obj(raw); return r.attributes ? { id: r.id, ...obj(r.attributes) } : r }
const unwrapData = (body: unknown): unknown => { const b = obj(body); return b.data !== undefined && !Array.isArray(b.data) ? b.data : body }

export function normalizeMedia(raw: unknown): MediaItem {
  const m = flat(raw)
  const mime = str(m.mime_type) ?? str(m.mime)
  return {
    id: String(m.id ?? ''),
    kind: m.kind === 'image' || m.kind === 'video' ? m.kind : mime?.startsWith('video/') ? 'video' : mime?.startsWith('image/') ? 'image' : null,
    variant: (MEDIA_VARIANTS as readonly string[]).includes(m.variant as string) ? (m.variant as MediaVariant) : null,
    alt_text: str(m.alt_text),
    mime_type: mime,
    size_bytes: num(m.size_bytes) ?? num(m.size),
    filename: str(m.original_name) ?? str(m.filename) ?? str(m.name),
  }
}

export function normalizePage(raw: unknown): InfoPage {
  const p = flat(raw)
  const vis = p.visibility
  return {
    id: String(p.id ?? ''),
    title: str(p.title) ?? 'Untitled page',
    slug: str(p.slug) ?? '',
    status: p.status === 'published' ? 'published' : 'draft',
    visibility: (ANNOUNCEMENT_VISIBILITIES as readonly string[]).includes(vis as string) ? (vis as InfoPage['visibility']) : null,
    body_html: str(p.body_html),
    cta_label: str(p.cta_label),
    media: Array.isArray(p.media) ? p.media.map(normalizeMedia) : [],
  }
}

function normalizeAudience(raw: unknown): AnnouncementAudience | null {
  if (!raw || typeof raw !== 'object') return null
  const a = obj(raw)
  return { mode: a.mode === 'selected' ? 'selected' : 'all', role_ids: ids(a.role_ids), user_ids: ids(a.user_ids), cluster_ids: ids(a.cluster_ids) }
}

export function normalizePlacement(raw: unknown): AnnouncementPlacement {
  const p = obj(raw)
  return { placement: oneOf(PLACEMENTS, p.placement, 'hero_banner'), display_order: num(p.display_order) ?? 0, is_featured: p.is_featured === true }
}

export function normalizeAnnouncement(raw: unknown): Announcement {
  const a = flat(raw)
  const pageRaw = a.information_page ?? a.page
  const page = pageRaw ? normalizePage(pageRaw) : null
  const org = obj(a.organization)
  return {
    id: String(a.id ?? ''),
    type: oneOf(ANNOUNCEMENT_TYPES, a.type, 'product_announcement'),
    visibility: oneOf(ANNOUNCEMENT_VISIBILITIES, a.visibility, 'public'),
    status: oneOf(ANNOUNCEMENT_STATUSES, a.status, 'draft'),
    title: str(a.title) ?? 'Untitled',
    summary: str(a.summary),
    body_html: str(a.body_html),
    organization_id: (a.organization_id as string | number | null | undefined) ?? (org.id as string | number | undefined) ?? null,
    organization_name: str(a.organization_name) ?? str(org.name),
    audience: normalizeAudience(a.audience),
    requires_acknowledgement: a.requires_acknowledgement === true,
    placements: Array.isArray(a.placements) ? a.placements.map(normalizePlacement) : [],
    media: Array.isArray(a.media) ? a.media.map(normalizeMedia) : [],
    page,
    cta_label: str(a.cta_label) ?? page?.cta_label ?? null,
    publish_at: str(a.publish_at),
    published_at: str(a.published_at),
    expires_at: str(a.expires_at),
    publication_error: str(a.publication_error),
    created_at: str(a.created_at),
    updated_at: str(a.updated_at),
  }
}

const one = (body: unknown) => normalizeAnnouncement(unwrapData(body))

/** The list documents no filters and a 100-row cap, so fetch the newest 100 and filter in the client. */
export async function listAnnouncements() {
  const { data } = await api.get(BASE, { params: { per_page: 100 } })
  const page = normalizePaginated<unknown>(data)
  return { announcements: page.data.map(normalizeAnnouncement), total: page.meta.total }
}
export async function getAnnouncement(id: string) { return one((await api.get(`${BASE}/${id}`)).data) }
export async function createAnnouncement(d: AnnouncementDraft) { return one((await api.post(BASE, toPayload(d))).data) }
export async function updateAnnouncement(id: string, d: AnnouncementDraft) { return one((await api.patch(`${BASE}/${id}`, toPayload(d))).data) }
/** Publishes now, or schedules when the saved `publish_at` is in the future. Takes no body. */
export async function publishAnnouncement(id: string) { return one((await api.post(`${BASE}/${id}/publish`)).data) }
export async function unscheduleAnnouncement(id: string) { return one((await api.post(`${BASE}/${id}/unschedule`)).data) }
export async function archiveAnnouncement(id: string) { return one((await api.post(`${BASE}/${id}/archive`)).data) }
/** Creates a new draft copy (201). The request has no body. */
export async function copyAnnouncement(id: string) { return one((await api.post(`${BASE}/${id}/copies`)).data) }
/** Public drafts only. An empty array clears the selection. */
export async function savePlacements(id: string, placements: AnnouncementPlacement[]) {
  const { data } = await api.put(`${BASE}/${id}/placements`, { placements })
  const list = obj(unwrapData(data)).placements ?? unwrapData(data)
  return Array.isArray(list) ? list.map(normalizePlacement) : placements
}

// ─── Information pages (the CTA) ──────────────────────────────────────────────
export async function searchPages(id: string, q: string): Promise<InfoPage[]> {
  const { data } = await api.get(`${BASE}/${id}/pages`, { params: { q: q || undefined } })
  const inner = unwrapData(data)
  const list = Array.isArray(inner) ? inner : obj(inner).data ?? obj(inner).pages ?? []
  return (list as unknown[]).map(normalizePage)
}
export interface PageInput { title: string; slug: string; body_html: string; cta_label?: string }
/** Creates a draft page and attaches it to the draft. No URL is supplied. */
export async function createPage(id: string, input: PageInput) { return normalizePage(unwrapData((await api.post(`${BASE}/${id}/pages`, input)).data)) }
export async function updatePage(id: string, pageId: string, input: Partial<PageInput>) { return normalizePage(unwrapData((await api.patch(`${BASE}/${id}/pages/${pageId}`, input)).data)) }
/** Select an accessible page, or pass null to clear the CTA. */
export async function setCta(id: string, pageId: string | null, ctaLabel?: string) {
  const { data } = await api.put(`${BASE}/${id}/cta`, { information_page_id: pageId, cta_label: ctaLabel })
  return data
}

// ─── Media (announcement: BASE/{id}, page: BASE/{id}/pages/{pageId}) ──────────
export const announcementMediaBase = (id: string) => `${BASE}/${id}`
export const pageMediaBase = (id: string, pageId: string) => `${BASE}/${id}/pages/${pageId}`

export async function listMedia(base: string): Promise<MediaItem[]> {
  const { data } = await api.get(`${base}/media`)
  const inner = unwrapData(data)
  const list = Array.isArray(inner) ? inner : obj(inner).data ?? obj(inner).media ?? []
  return (list as unknown[]).map(normalizeMedia)
}
export async function uploadMedia(base: string, input: { file: File; variant: MediaVariant; alt_text?: string }, onProgress?: (percent: number) => void) {
  const form = new FormData()
  form.append('file', input.file)
  form.append('variant', input.variant)
  if (input.alt_text?.trim()) form.append('alt_text', input.alt_text.trim())
  const { data } = await api.post(`${base}/media`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: e => { if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100)) },
  })
  return normalizeMedia(unwrapData(data))
}
export async function deleteMedia(base: string, mediaId: string) { await api.delete(`${base}/media/${mediaId}`) }
/** Short-lived signed URL; the API returns no permanent URL. */
export async function mediaPreviewUrl(base: string, mediaId: string): Promise<string | null> {
  const { data } = await api.get(`${base}/media/${mediaId}/preview`)
  const d = obj(unwrapData(data))
  return str(d.url) ?? str(d.preview_url) ?? str(d.temporary_url)
}

// ─── Metrics ──────────────────────────────────────────────────────────────────
const n = (v: unknown) => num(v)
export function normalizeEngagement(body: unknown): EngagementMetrics {
  const e = obj(unwrapData(body))
  return {
    snapshot_available: e.snapshot_available === true,
    recipient_snapshot_at: str(e.recipient_snapshot_at),
    intended_recipient_count: n(e.intended_recipient_count), read_count: n(e.read_count), unread_count: n(e.unread_count),
    acknowledgement_count: n(e.acknowledgement_count), outstanding_acknowledgement_count: n(e.outstanding_acknowledgement_count),
    in_app_attempt_count: n(e.in_app_attempt_count), in_app_delivered_recipient_count: n(e.in_app_delivered_recipient_count),
    in_app_failed_attempt_count: n(e.in_app_failed_attempt_count), in_app_pending_attempt_count: n(e.in_app_pending_attempt_count),
    in_app_skipped_attempt_count: n(e.in_app_skipped_attempt_count),
    push_attempt_count: n(e.push_attempt_count), push_accepted_recipient_count: n(e.push_accepted_recipient_count),
    push_failed_attempt_count: n(e.push_failed_attempt_count), push_token_expired_count: n(e.push_token_expired_count),
    push_pending_attempt_count: n(e.push_pending_attempt_count), push_skipped_attempt_count: n(e.push_skipped_attempt_count),
  }
}
export function normalizePerformance(body: unknown): PerformanceMetrics {
  const p = obj(unwrapData(body))
  return { impressions: n(p.impressions) ?? 0, detail_views: n(p.detail_views) ?? 0, cta_clicks: n(p.cta_clicks) ?? 0, identified_impressions: n(p.identified_impressions) ?? 0, unique_reach: n(p.unique_reach) }
}
/** Private announcements only. 409 until published, 422 for public ones. */
export async function getEngagement(id: string) { return normalizeEngagement((await api.get(`${BASE}/${id}/engagement`)).data) }
/** Public announcements only. `from`/`to` are inclusive UTC dates (YYYY-MM-DD). */
export async function getPerformance(id: string, range: { from?: string; to?: string } = {}) {
  return normalizePerformance((await api.get(`${BASE}/${id}/performance`, { params: { from: range.from || undefined, to: range.to || undefined } })).data)
}
