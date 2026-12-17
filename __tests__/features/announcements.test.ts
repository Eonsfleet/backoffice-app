import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/api/client', () => ({ api: {} }))

import { normalizeAnnouncement } from '@/features/announcements/api'
import { allowedActions, excerpt, isLive, isSafeExternalUrl, isSafeLinkHref, slugify, validateAnnouncement } from '@/features/announcements/lib'
import { canAccessNavigation, getRouteItem } from '@/lib/navigation'
import type { AnnouncementInput } from '@/features/announcements/types'

const valid = (over: Partial<AnnouncementInput> = {}): Partial<AnnouncementInput> => ({
  type: 'promotion', visibility: 'public', title: 'Holiday offer', summary: 'Save 20%', body: '<p>Details</p>',
  cta: null, placements: [{ placement: 'hero_banner', display_order: 0, featured: false, starts_at: null, ends_at: null }],
  audience: null, requires_acknowledgement: false, publish_at: null, expires_at: null, ...over,
})
const fields = (i: ReturnType<typeof validateAnnouncement>) => i.map(x => x.field)

describe('validateAnnouncement', () => {
  it('only needs a title to save a draft', () => {
    expect(validateAnnouncement({ title: 'x' }, 'draft')).toEqual([])
    expect(fields(validateAnnouncement({}, 'draft'))).toEqual(['title'])
  })
  it('accepts a complete public announcement with no CTA', () => {
    expect(validateAnnouncement(valid(), 'publish')).toEqual([])
  })
  it('requires a placement for public and forbids them for private', () => {
    expect(fields(validateAnnouncement(valid({ placements: [] }), 'publish'))).toContain('placements')
    expect(fields(validateAnnouncement(valid({ visibility: 'authenticated' }), 'publish'))).toContain('placements')
  })
  it('requires an organisation for organisation visibility', () => {
    const base = valid({ visibility: 'organisation', placements: [], type: 'operational_announcement' })
    expect(fields(validateAnnouncement(base, 'publish'))).toContain('audience')
  })
  it('blocks public operational announcements and public acknowledgement', () => {
    expect(fields(validateAnnouncement(valid({ type: 'operational_announcement' }), 'publish'))).toContain('visibility')
    expect(fields(validateAnnouncement(valid({ requires_acknowledgement: true }), 'publish'))).toContain('requires_acknowledgement')
  })
  it('never requires a URL for a page CTA, only a selected page', () => {
    const page = { kind: 'page' as const, page_id: 'p1', title: 'T', url: null }
    expect(validateAnnouncement(valid({ cta: { label: 'Learn More', destination: page } }), 'publish')).toEqual([])
    expect(fields(validateAnnouncement(valid({ cta: { label: 'Learn More', destination: { ...page, page_id: '' } } }), 'publish'))).toContain('cta')
  })
  it('rejects unsafe external links', () => {
    expect(isSafeExternalUrl('https://example.com/a')).toBe(true)
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'example.com', '']) expect(isSafeExternalUrl(bad)).toBe(false)
  })
  it('checks schedule order and expiry in the past', () => {
    const now = new Date('2026-12-16T10:00:00Z')
    expect(fields(validateAnnouncement(valid({ expires_at: '2026-12-01T00:00:00Z' }), 'publish', now))).toContain('expires_at')
    expect(fields(validateAnnouncement(valid({ publish_at: '2026-12-20T00:00:00Z', expires_at: '2026-12-19T00:00:00Z' }), 'publish', now))).toContain('expires_at')
  })
})

describe('isSafeLinkHref', () => {
  it('allows http(s), mailto, tel and same-site paths only', () => {
    for (const ok of ['https://a.example/x', 'http://a.example', 'mailto:a@b.co', 'tel:+2348012345678', '/holiday-offer']) expect(isSafeLinkHref(ok)).toBe(true)
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', '//evil.example', 'example.com', 'ftp://x.example', '']) expect(isSafeLinkHref(bad)).toBe(false)
  })
})

describe('helpers', () => {
  it('slugifies', () => { expect(slugify('  Café Offer: 20% off!  ')).toBe('cafe-offer-20-off') })
  it('excerpts plain text from html', () => { expect(excerpt('<p>Hello <b>world</b></p>')).toBe('Hello world') })
  it('limits actions by status', () => {
    expect(allowedActions('archived')).toMatchObject({ edit: false, publish: false, archive: false, duplicate: true })
    expect(allowedActions('draft').publish).toBe(true)
  })
  it('knows when published content is live', () => {
    const now = new Date('2026-12-16T10:00:00Z')
    expect(isLive({ status: 'published', publish_at: null, expires_at: '2026-12-17T00:00:00Z' }, now)).toBe(true)
    expect(isLive({ status: 'published', publish_at: null, expires_at: '2026-12-15T00:00:00Z' }, now)).toBe(false)
    expect(isLive({ status: 'scheduled', publish_at: null, expires_at: null }, now)).toBe(false)
  })
})

describe('normalizeAnnouncement', () => {
  it('survives a sparse or malformed payload', () => {
    const a = normalizeAnnouncement({ id: 7, status: 'bogus', type: 'promotion' })
    expect(a).toMatchObject({ id: '7', status: 'draft', type: 'promotion', title: 'Untitled', placements: [], media: [] })
    expect(normalizeAnnouncement(null).id).toBe('')
  })
  it('unwraps an attributes envelope', () => {
    expect(normalizeAnnouncement({ id: 1, attributes: { title: 'Hi', status: 'published' } })).toMatchObject({ title: 'Hi', status: 'published' })
  })
})

describe('navigation', () => {
  const user = (role: string, permissions?: string[]) => ({ id: '1', name: 'T', email: 't@x.com', avatar: null, last_login: null, role, permissions })
  it('gates the entry behind admin.announcements.view', () => {
    const item = getRouteItem('/announcements')!
    expect(item.href).toBe('/announcements')
    expect(canAccessNavigation(user('super_admin'), item)).toBe(true)
    expect(canAccessNavigation(user('support'), item)).toBe(false)
    expect(canAccessNavigation(user('custom', ['admin.announcements.view']), item)).toBe(true)
  })
})
