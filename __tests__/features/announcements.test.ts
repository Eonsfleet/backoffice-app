import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/api/client', () => ({ api: {} }))

import { normalizeAnnouncement, normalizeEngagement, normalizeMedia, normalizePerformance } from '@/features/announcements/api'
import { allowedActions, emptyDraft, excerpt, filterAnnouncements, isSafeLinkHref, slugify, toPayload, validateAnnouncement, validateMediaFile } from '@/features/announcements/lib'
import { canAccessNavigation, getRouteItem } from '@/lib/navigation'
import type { AnnouncementDraft } from '@/features/announcements/types'

const valid = (over: Partial<AnnouncementDraft> = {}): AnnouncementDraft => ({
  ...emptyDraft(), type: 'promotion', visibility: 'public', title: 'Holiday offer', summary: 'Save 20%', body_html: '<p>Details</p>', ...over,
})
const fields = (i: ReturnType<typeof validateAnnouncement>) => i.map(x => x.field)
const orgDraft = (over: Partial<AnnouncementDraft> = {}) => valid({ type: 'operational_announcement', visibility: 'organization_specific', organization_id: 11, audience: { mode: 'all', role_ids: [], user_ids: [], cluster_ids: [] }, ...over })

describe('validateAnnouncement', () => {
  it('only needs a title to save a draft', () => {
    expect(validateAnnouncement({ title: 'x' }, 'draft')).toEqual([])
    expect(fields(validateAnnouncement({}, 'draft'))).toEqual(['title'])
  })
  it('accepts a complete public announcement with no placement and no page', () => {
    expect(validateAnnouncement(valid(), 'publish')).toEqual([])
  })
  it('requires summary and a non-empty message', () => {
    expect(fields(validateAnnouncement(valid({ summary: ' ', body_html: '<p><br></p>' }), 'publish'))).toEqual(['summary', 'body_html'])
  })
  it('forbids placements on private announcements and acknowledgement on public ones', () => {
    const p = [{ placement: 'hero_banner' as const, display_order: 0, is_featured: false }]
    expect(fields(validateAnnouncement(valid({ visibility: 'authenticated', placements: p }), 'publish'))).toContain('placements')
    expect(fields(validateAnnouncement(valid({ requires_acknowledgement: true }), 'publish'))).toContain('requires_acknowledgement')
  })
  it('operational announcements must be organization specific', () => {
    expect(fields(validateAnnouncement(valid({ type: 'operational_announcement' }), 'publish'))).toContain('visibility')
    expect(validateAnnouncement(orgDraft(), 'publish')).toEqual([])
  })
  it('organization specific needs an organization and an explicit audience', () => {
    expect(fields(validateAnnouncement(orgDraft({ organization_id: null }), 'publish'))).toContain('organization_id')
    expect(fields(validateAnnouncement(orgDraft({ audience: null }), 'publish'))).toContain('audience')
  })
  it('selected audience needs at least one target', () => {
    const none = { mode: 'selected' as const, role_ids: [], user_ids: [], cluster_ids: [] }
    expect(fields(validateAnnouncement(orgDraft({ audience: none }), 'publish'))).toContain('audience')
    expect(validateAnnouncement(orgDraft({ audience: { ...none, role_ids: [2] } }), 'publish')).toEqual([])
  })
  it('checks schedule order and expiry in the past', () => {
    const now = new Date('2026-12-16T10:00:00Z')
    expect(fields(validateAnnouncement(valid({ expires_at: '2026-12-01T00:00:00Z' }), 'publish', now))).toContain('expires_at')
    expect(fields(validateAnnouncement(valid({ publish_at: '2026-12-20T00:00:00Z', expires_at: '2026-12-19T00:00:00Z' }), 'publish', now))).toContain('expires_at')
    expect(validateAnnouncement(valid({ publish_at: '2026-12-20T00:00:00Z', expires_at: '2026-12-25T00:00:00Z' }), 'publish', now)).toEqual([])
  })
})

describe('toPayload', () => {
  it('omits organization, audience and acknowledgement for public drafts', () => {
    const p = toPayload(valid({ organization_id: 11, requires_acknowledgement: true }))
    expect(p).not.toHaveProperty('organization_id')
    expect(p).not.toHaveProperty('audience')
    expect(p).not.toHaveProperty('requires_acknowledgement')
  })
  it('omits organization and audience for authenticated but keeps acknowledgement', () => {
    const p = toPayload(valid({ visibility: 'authenticated', requires_acknowledgement: true }))
    expect(p).toMatchObject({ requires_acknowledgement: true })
    expect(p).not.toHaveProperty('organization_id')
  })
  it('sends organization and audience for organization specific drafts', () => {
    expect(toPayload(orgDraft())).toMatchObject({ organization_id: 11, audience: { mode: 'all' }, visibility: 'organization_specific' })
  })
  it('trims, and sends empty optional text as null so it can be cleared', () => {
    expect(toPayload(valid({ title: '  Hi  ', summary: ' ', body_html: '' }))).toMatchObject({ title: 'Hi', summary: null, body_html: null })
  })
  it('never carries placements (they use their own endpoint)', () => {
    expect(toPayload(valid({ placements: [{ placement: 'hero_banner', display_order: 0, is_featured: true }] }))).not.toHaveProperty('placements')
  })
})

describe('validateMediaFile', () => {
  const png = { type: 'image/png', size: 1000 }
  it('accepts supported images with alt text and videos as inline', () => {
    expect(validateMediaFile(png, 'desktop', 'A truck')).toBeNull()
    expect(validateMediaFile({ type: 'video/mp4', size: 5e6 }, 'inline', '')).toBeNull()
    expect(validateMediaFile(png, 'poster', '')).toBeNull()
  })
  it('requires alt text for images other than posters', () => {
    expect(validateMediaFile(png, 'mobile', ' ')).toMatch(/alt text/)
  })
  it('rejects unsupported types and oversized files', () => {
    expect(validateMediaFile({ type: 'image/gif', size: 10 }, 'desktop', 'x')).toMatch(/not supported/)
    expect(validateMediaFile({ type: 'application/pdf', size: 10 }, 'desktop', 'x')).toMatch(/not supported/)
    expect(validateMediaFile({ type: 'image/png', size: 10 * 1024 * 1024 + 1 }, 'desktop', 'x')).toMatch(/10 MB/)
    expect(validateMediaFile({ type: 'video/webm', size: 18 * 1024 * 1024 + 1 }, 'inline', '')).toMatch(/18 MB/)
  })
  it('keeps videos on the inline variant', () => {
    expect(validateMediaFile({ type: 'video/mp4', size: 1 }, 'desktop', '')).toMatch(/inline/)
  })
})

describe('helpers', () => {
  it('slugifies', () => { expect(slugify('  Café Offer: 20% off!  ')).toBe('cafe-offer-20-off') })
  it('excerpts plain text from html', () => { expect(excerpt('<p>Hello <b>world</b></p>')).toBe('Hello world') })
  it('allows only safe link targets', () => {
    for (const ok of ['https://a.example/x', 'mailto:a@b.co', 'tel:+2348012345678', '/holiday-offer']) expect(isSafeLinkHref(ok)).toBe(true)
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'example.com', 'ftp://x.example', '']) expect(isSafeLinkHref(bad)).toBe(false)
  })
  it('allows actions by status', () => {
    expect(allowedActions('draft')).toMatchObject({ edit: true, publish: true, unschedule: false, metrics: false })
    expect(allowedActions('scheduled')).toMatchObject({ publish: false, unschedule: true, archive: true })
    expect(allowedActions('published')).toMatchObject({ publish: false, metrics: true })
    expect(allowedActions('archived')).toMatchObject({ edit: false, archive: false, copy: true, metrics: true })
  })
  it('filters the loaded list in the client', () => {
    const list = [normalizeAnnouncement({ id: 1, title: 'Holiday', status: 'published' }), normalizeAnnouncement({ id: 2, title: 'Maintenance', summary: 'holiday hours', status: 'draft', visibility: 'authenticated' })]
    const f = (o: object) => filterAnnouncements(list, { q: '', status: 'all', type: 'all', visibility: 'all', ...o }).map(a => a.id)
    expect(f({ q: 'holiday' })).toEqual(['1', '2'])
    expect(f({ status: 'draft' })).toEqual(['2'])
    expect(f({ visibility: 'public' })).toEqual(['1'])
  })
})

describe('normalizers', () => {
  it('survives a sparse or malformed announcement', () => {
    expect(normalizeAnnouncement({ id: 7, status: 'bogus', visibility: 'organisation' })).toMatchObject({ id: '7', status: 'draft', visibility: 'public', title: 'Untitled', placements: [], media: [], page: null, audience: null })
    expect(normalizeAnnouncement(null).id).toBe('')
  })
  it('reads the contract fields', () => {
    const a = normalizeAnnouncement({ id: 3, type: 'operational_announcement', visibility: 'organization_specific', status: 'scheduled', title: 'T', body_html: '<p>x</p>', organization_id: 11,
      audience: { mode: 'selected', role_ids: [1, '2'], user_ids: [], cluster_ids: [3] }, placements: [{ placement: 'promotional_cards', display_order: 2, is_featured: true }],
      publication_error: 'Audience empty', information_page: { id: 'p', title: 'Page', slug: 'page', status: 'draft', cta_label: 'Read More' } })
    expect(a).toMatchObject({ visibility: 'organization_specific', body_html: '<p>x</p>', publication_error: 'Audience empty', cta_label: 'Read More' })
    expect(a.audience).toEqual({ mode: 'selected', role_ids: [1, 2], user_ids: [], cluster_ids: [3] })
    expect(a.placements[0]).toEqual({ placement: 'promotional_cards', display_order: 2, is_featured: true })
    expect(a.page).toMatchObject({ id: 'p', slug: 'page', status: 'draft' })
  })
  it('unwraps an attributes envelope', () => {
    expect(normalizeAnnouncement({ id: 1, attributes: { title: 'Hi', status: 'published' } })).toMatchObject({ id: '1', title: 'Hi', status: 'published' })
  })
  it('infers media kind from the mime type', () => {
    expect(normalizeMedia({ id: 1, mime_type: 'video/mp4', variant: 'inline' })).toMatchObject({ kind: 'video', variant: 'inline' })
    expect(normalizeMedia({ id: 2, kind: 'image', variant: 'weird' }).variant).toBeNull()
  })
  it('keeps null metrics as null, not zero', () => {
    const e = normalizeEngagement({ data: { snapshot_available: false, read_count: null } })
    expect(e).toMatchObject({ snapshot_available: false, read_count: null, push_attempt_count: null })
    expect(normalizePerformance({ data: { impressions: 5, unique_reach: null } })).toMatchObject({ impressions: 5, detail_views: 0, unique_reach: null })
  })
})

describe('navigation', () => {
  const user = (role: string, permissions?: string[]) => ({ id: '1', name: 'T', email: 't@x.com', avatar: null, last_login: null, role, permissions })
  it('is limited to super-admins', () => {
    const item = getRouteItem('/announcements/12/edit')!
    expect(item.href).toBe('/announcements')
    expect(canAccessNavigation(user('super_admin'), item)).toBe(true)
    expect(canAccessNavigation(user('support'), item)).toBe(false)
    expect(canAccessNavigation(user('custom', ['admin.announcements.view']), item)).toBe(false)
  })
})
