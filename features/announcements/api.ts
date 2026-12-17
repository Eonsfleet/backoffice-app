import { api } from '@/lib/api/client'
import { normalizePaginated } from '@/lib/api/utils'
import type { PaginatedResponse } from '@/types/api'
import {
  ANNOUNCEMENT_STATUSES, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES,
  type Announcement, type AnnouncementFilters, type AnnouncementInput,
} from './types'

const BASE = '/admin/announcements'

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null)
const oneOf = <T extends string>(list: readonly T[], v: unknown, fallback: T): T => (list as readonly string[]).includes(v as string) ? (v as T) : fallback

/** Tolerates `{ id, attributes }` envelopes and missing keys. */
export function normalizeAnnouncement(raw: unknown): Announcement {
  const r = raw as Record<string, unknown>
  const src = (r?.attributes ? { id: r.id, ...(r.attributes as object) } : r ?? {}) as Record<string, unknown>
  return {
    id: String(src.id ?? ''),
    slug: str(src.slug) ?? '',
    type: oneOf(ANNOUNCEMENT_TYPES, src.type, 'product_announcement'),
    visibility: oneOf(ANNOUNCEMENT_VISIBILITIES, src.visibility, 'public'),
    status: oneOf(ANNOUNCEMENT_STATUSES, src.status, 'draft'),
    title: str(src.title) ?? 'Untitled',
    summary: str(src.summary),
    body: str(src.body),
    cta: (src.cta as Announcement['cta']) ?? null,
    media: Array.isArray(src.media) ? (src.media as Announcement['media']) : [],
    placements: Array.isArray(src.placements) ? (src.placements as Announcement['placements']) : [],
    audience: (src.audience as Announcement['audience']) ?? null,
    requires_acknowledgement: src.requires_acknowledgement === true,
    organisation_name: str(src.organisation_name),
    publish_at: str(src.publish_at),
    expires_at: str(src.expires_at),
    created_at: str(src.created_at),
    updated_at: str(src.updated_at),
  }
}

const unwrap = (body: unknown) => normalizeAnnouncement((body as { data?: unknown })?.data ?? body)

export async function listAnnouncements(filters: AnnouncementFilters = {}): Promise<PaginatedResponse<Announcement>> {
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined && v !== '' && v !== 'all'))
  const { data } = await api.get(BASE, { params })
  const page = normalizePaginated<unknown>(data)
  return { ...page, data: page.data.map(normalizeAnnouncement) }
}

export async function getAnnouncement(id: string) {
  const { data } = await api.get(`${BASE}/${id}`)
  return unwrap(data)
}
export async function createAnnouncement(input: Partial<AnnouncementInput>) {
  const { data } = await api.post(BASE, input)
  return unwrap(data)
}
export async function updateAnnouncement(id: string, input: Partial<AnnouncementInput>) {
  const { data } = await api.patch(`${BASE}/${id}`, input)
  return unwrap(data)
}
/** Publishes now, or schedules when `publish_at` is in the future. */
export async function publishAnnouncement(id: string, publishAt?: string | null) {
  const { data } = await api.post(`${BASE}/${id}/publish`, publishAt ? { publish_at: publishAt } : {})
  return unwrap(data)
}
export async function archiveAnnouncement(id: string) {
  const { data } = await api.post(`${BASE}/${id}/archive`)
  return unwrap(data)
}
export async function duplicateAnnouncement(id: string) {
  const { data } = await api.post(`${BASE}/${id}/duplicate`)
  return unwrap(data)
}
