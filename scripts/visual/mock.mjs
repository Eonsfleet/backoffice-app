// Shared mock backend for the visual scripts, following the EA-97 announcements contract.
// Stateful: created/updated records persist for the life of the page. `calls` records every request.
export const BASE = process.env.APP_URL ?? 'http://localhost:3100'

export const user = { id: '1', name: 'Test Admin', email: 'admin@example.com', avatar: null, last_login: null, role: 'super_admin', permissions: [] }
const now = Date.now()
const iso = d => new Date(now + d * 864e5).toISOString()
const SVG = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="320"><rect width="640" height="320" fill="#2563eb"/><text x="320" y="170" font-size="40" fill="white" text-anchor="middle">Preview</text></svg>')}`

const base = (id, o) => ({ id, type: 'promotion', visibility: 'public', status: 'draft', title: 'Untitled', summary: null, body_html: null, organization_id: null, audience: null, requires_acknowledgement: false, placements: [], media: [], information_page: null, publish_at: null, published_at: null, expires_at: null, publication_error: null, created_at: iso(-3), updated_at: iso(-1), ...o })
const seed = () => [
  base(1, { title: 'Holiday fleet offer', summary: 'Save 20% on new tracker installs through January.', body_html: '<h2>Save 20%</h2><p>Book before <strong>31 January</strong>.</p><ul><li>Free install</li><li>12-month warranty</li></ul>', status: 'published', published_at: iso(-2), expires_at: iso(20), placements: [{ placement: 'hero_banner', display_order: 0, is_featured: true }, { placement: 'promotional_cards', display_order: 1, is_featured: false }], information_page: { id: 'p1', title: 'Holiday offer details', slug: 'holiday-offer', status: 'published', visibility: 'public', body_html: '<p>x</p>', cta_label: 'Get Started', media: [] }, cta_label: 'Get Started' }),
  base(2, { title: 'Scheduled maintenance window', summary: 'Brief downtime on Saturday night.', body_html: '<p>Maintenance.</p>', type: 'product_announcement', status: 'scheduled', visibility: 'authenticated', publish_at: iso(2) }),
  base(3, { title: 'Driver safety reminder', summary: 'Complete the new check-in.', body_html: '<p>Please complete the new check-in.</p>', type: 'operational_announcement', visibility: 'organization_specific', organization_id: 11, organization_name: 'Acme Logistics', audience: { mode: 'selected', role_ids: [2], user_ids: [], cluster_ids: [] }, requires_acknowledgement: true, status: 'published', published_at: iso(-1) }),
  base(4, { title: 'Black Friday wrap-up', status: 'expired', published_at: iso(-12), expires_at: iso(-5), placements: [{ placement: 'announcement_strip', display_order: 0, is_featured: false }] }),
  base(5, { title: 'Hostile content', summary: 'sanitizer fixture', status: 'draft', body_html: '<p onclick="alert(1)">Hi<script>window.__xss=1</script><img src=x onerror="window.__xss=2"><a href="javascript:window.__xss=3">bad</a> <a href="https://ok.example/x">good</a></p><iframe src="https://evil.example"></iframe>' }),
  base(6, { title: 'Old policy', status: 'draft', summary: 'Scheduled run failed', body_html: '<p>x</p>', publication_error: 'The linked page no longer has content.' }),
  base(7, { title: 'Legacy private notice', visibility: 'authenticated', status: 'published', published_at: iso(-30), summary: 's', body_html: '<p>x</p>' }),
]
const pages = [
  { id: 'p1', title: 'Holiday offer details', slug: 'holiday-offer', status: 'published', visibility: 'public', body_html: '<p>x</p>', media: [] },
  { id: 'p2', title: 'Scheduled maintenance FAQ', slug: 'maintenance-faq', status: 'published', visibility: 'authenticated', body_html: '<p>x</p>', media: [] },
  { id: 'p3', title: 'Driver check-in guide', slug: 'driver-check-in', status: 'draft', visibility: 'organization_specific', body_html: '<p>x</p>', media: [] },
]
const orgs = [{ id: 11, name: 'Acme Logistics' }, { id: 12, name: 'Northwind Haulage' }]
const roles = [{ id: 1, name: 'fleet_manager', type: 'client' }, { id: 2, name: 'driver', type: 'client' }]
const users = [{ id: 21, name: 'Ada Obi', email: 'ada@acme.test' }, { id: 22, name: 'Kofi Mensah', email: 'kofi@acme.test' }]

export async function mockBackend(page, { scenario = 'normal' } = {}) {
  const calls = []
  const db = seed()
  const media = { }                  // base path -> items
  let nextId = 100, nextMedia = 1
  const find = id => db.find(x => String(x.id) === String(id))

  // The app resolves its API host from the git branch (see next.config.ts), so intercept every
  // eonsfleet.io host: the harness must never reach a real backend.
  await page.route(/^https?:\/\/([^/]*\.)?(eonsfleet\.io|mock\.local)\//, route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const path = url.pathname.replace(/^.*?(\/admin|\/auth)/, '$1')
    const text = req.postData() ?? ''
    const isMultipart = (req.headers()['content-type'] ?? '').includes('multipart')
    const body = isMultipart ? null : (() => { try { return JSON.parse(text) } catch { return null } })()
    calls.push({ method, path, query: Object.fromEntries(url.searchParams), body, multipart: isMultipart ? { variant: /name="variant"\r\n\r\n([^\r]+)/.exec(text)?.[1], alt_text: /name="alt_text"\r\n\r\n([^\r]+)/.exec(text)?.[1], filename: /filename="([^"]+)"/.exec(text)?.[1] } : null })
    const paged = data => json({ data, meta: { current_page: 1, last_page: 1, per_page: 100, total: data.length } })
    const nf = () => json({ message: 'Not found' }, 404)

    if (path === '/auth/admin/me') return json({ data: user })
    if (path === '/admin/organizations') return paged(orgs.filter(o => o.name.toLowerCase().includes((url.searchParams.get('q') ?? '').toLowerCase())))
    if (path === '/admin/roles') return json({ data: { roles } })
    if (path === '/admin/users') return json({ data: { users: users.map(u => ({ id: u.id, attributes: { full_name: u.name, email: u.email } })), pagination: { current: 1, lastPage: 1, perPage: 20, total: 2 } } })

    if (path === '/admin/announcements') {
      if (scenario === 'error' && method === 'GET') return json({ message: 'boom' }, 500)
      if (method === 'POST') {
        if (body.visibility === 'public' && ('organization_id' in body || 'audience' in body)) return json({ message: 'organization_id is not allowed', errors: { organization_id: ['Not allowed for public announcements.'] } }, 422)
        const a = base(nextId++, { ...body, status: 'draft', information_page: null }); db.unshift(a); return json({ data: a }, 201)
      }
      return paged(scenario === 'empty' ? [] : db)
    }
    let m = path.match(/^\/admin\/announcements\/(\w+)$/)
    if (m) { const a = find(m[1]); if (!a) return nf(); if (method === 'PATCH') Object.assign(a, body); return json({ data: a }) }
    m = path.match(/^\/admin\/announcements\/(\w+)\/(publish|unschedule|archive|copies)$/)
    if (m) {
      const a = find(m[1]); if (!a) return nf()
      if (m[2] === 'copies') { const c = base(nextId++, { ...a, id: undefined, status: 'draft', published_at: null, publish_at: null, expires_at: null, title: a.title }); c.id = nextId - 1; db.unshift(c); return json({ data: c }, 201) }
      if (m[2] === 'publish') { if (a.publish_at && new Date(a.publish_at) > new Date()) a.status = 'scheduled'; else { a.status = 'published'; a.published_at = new Date().toISOString() } }
      if (m[2] === 'unschedule') a.status = 'draft'
      if (m[2] === 'archive') a.status = 'archived'
      return json({ data: a })
    }
    m = path.match(/^\/admin\/announcements\/(\w+)\/placements$/)
    if (m) { const a = find(m[1]); if (!a) return nf(); a.placements = body.placements; return json({ data: { placements: a.placements } }) }
    m = path.match(/^\/admin\/announcements\/(\w+)\/pages$/)
    if (m) {
      const a = find(m[1]); if (!a) return nf()
      if (method === 'POST') { const p = { id: `pn${nextId++}`, status: 'draft', visibility: a.visibility, media: [], ...body }; pages.push(p); a.information_page = p; a.cta_label = body.cta_label; return json({ data: p }, 201) }
      const q = (url.searchParams.get('q') ?? '').toLowerCase(); return json({ data: pages.filter(p => p.title.toLowerCase().includes(q)) })
    }
    m = path.match(/^\/admin\/announcements\/(\w+)\/pages\/(\w+)$/)
    if (m && method === 'PATCH') { const p = pages.find(x => x.id === m[2]); if (!p) return nf(); Object.assign(p, body); return json({ data: p }) }
    m = path.match(/^\/admin\/announcements\/(\w+)\/cta$/)
    if (m) { const a = find(m[1]); if (!a) return nf(); a.information_page = body.information_page_id ? pages.find(p => p.id === body.information_page_id) : null; a.cta_label = body.cta_label ?? null; return json({ data: a }) }

    // Media for announcements and pages.
    m = path.match(/^(\/admin\/announcements\/\w+(?:\/pages\/\w+)?)\/media(?:\/(\w+))?(\/preview)?$/)
    if (m) {
      const list = (media[m[1]] ??= [])
      if (m[3]) return json({ data: { url: SVG, expires_in: 300 } })
      if (method === 'POST') {
        const variant = calls.at(-1).multipart.variant
        const item = { id: `m${nextMedia++}`, kind: 'image', variant, alt_text: calls.at(-1).multipart.alt_text ?? null, mime_type: 'image/png', size_bytes: 2048, original_name: calls.at(-1).multipart.filename }
        list.push(item); return json({ data: item }, 201)
      }
      if (method === 'DELETE') { const i = list.findIndex(x => x.id === m[2]); if (i >= 0) list.splice(i, 1); return json({ data: null }) }
      return json({ data: list })
    }
    m = path.match(/^\/admin\/announcements\/(\w+)\/engagement$/)
    if (m) {
      const a = find(m[1]); if (!a) return nf()
      if (a.visibility === 'public') return json({ message: 'Public announcements have no engagement.' }, 422)
      if (a.status === 'draft' || a.status === 'scheduled') return json({ message: 'Not published.' }, 409)
      if (a.id === 7) return json({ data: { snapshot_available: false, recipient_snapshot_at: null, intended_recipient_count: null, read_count: null, unread_count: null, acknowledgement_count: null, outstanding_acknowledgement_count: null, in_app_attempt_count: null, push_attempt_count: null } })
      return json({ data: { snapshot_available: true, recipient_snapshot_at: iso(-1), intended_recipient_count: 40, read_count: 28, unread_count: 12, acknowledgement_count: 20, outstanding_acknowledgement_count: 8, in_app_attempt_count: 40, in_app_delivered_recipient_count: 40, in_app_failed_attempt_count: 0, in_app_pending_attempt_count: 0, in_app_skipped_attempt_count: 0, push_attempt_count: 31, push_accepted_recipient_count: 29, push_failed_attempt_count: 1, push_token_expired_count: 1, push_pending_attempt_count: 0, push_skipped_attempt_count: 9 } })
    }
    m = path.match(/^\/admin\/announcements\/(\w+)\/performance$/)
    if (m) {
      const a = find(m[1]); if (!a) return nf()
      if (a.visibility !== 'public') return json({ message: 'Private.' }, 422)
      if (a.status === 'draft' || a.status === 'scheduled') return json({ message: 'Not published.' }, 409)
      const ranged = url.searchParams.has('from') || url.searchParams.has('to')
      return json({ data: ranged ? { impressions: 120, detail_views: 30, cta_clicks: 9, identified_impressions: 0, unique_reach: null } : { impressions: 1500, detail_views: 310, cta_clicks: 96, identified_impressions: 1200, unique_reach: 840 } })
    }
    return json({ data: [] })
  })
  return { calls, db, pages }
}
