// Shared mock backend for the visual scripts. Records mutating requests in `calls`.
const BASE = process.env.APP_URL ?? 'http://localhost:3100'
export { BASE }

export const user = { id: '1', name: 'Test Admin', email: 'admin@example.com', avatar: null, last_login: null, role: 'super_admin', permissions: [] }
const now = Date.now()
const iso = d => new Date(now + d * 864e5).toISOString()
const item = (id, o) => ({ id, slug: `a-${id}`, type: 'promotion', visibility: 'public', status: 'draft', title: 'Untitled', summary: null, body: null, cta: null, media: [], placements: [], audience: null, requires_acknowledgement: false, organisation_name: null, publish_at: null, expires_at: null, created_at: iso(-3), updated_at: iso(-1), ...o })
export const rows = [
  item(1, { title: 'Holiday fleet offer', summary: 'Save 20% on new tracker installs through January.', body: '<h2>Save 20%</h2><p>Book before <strong>31 January</strong>.</p><ul><li>Free install</li><li>12-month warranty</li></ul>', status: 'published', placements: [{ placement: 'hero_banner', display_order: 0, featured: true, starts_at: null, ends_at: null }, { placement: 'promo_cards', display_order: 1, featured: false, starts_at: null, ends_at: null }], publish_at: iso(-2), expires_at: iso(20), cta: { label: 'Get Started', destination: { kind: 'page', page_id: 'p1', title: 'Holiday offer details', url: '/holiday-offer' } } }),
  item(2, { title: 'Scheduled maintenance window', summary: 'Brief downtime on Saturday night.', type: 'product_announcement', status: 'scheduled', visibility: 'authenticated', publish_at: iso(2) }),
  item(3, { title: 'Driver safety reminder', body: '<p>Please complete the new check-in.</p>', type: 'operational_announcement', visibility: 'organisation', organisation_name: 'Acme Logistics', requires_acknowledgement: true }),
  item(4, { title: 'Black Friday wrap-up', status: 'expired', expires_at: iso(-5), placements: [{ placement: 'announcement_strip', display_order: 0, featured: false, starts_at: null, ends_at: null }] }),
]
rows.push(item(5, { title: 'Hostile content', summary: 'sanitizer fixture', status: 'draft', body: '<p onclick="alert(1)">Hi<script>window.__xss=1</script><img src=x onerror="window.__xss=2"><a href="javascript:window.__xss=3">bad</a> <a href="https://ok.example/x">good</a></p><iframe src="https://evil.example"></iframe>' }))
export const pages = [
  { id: 'p1', title: 'Holiday offer details', slug: 'holiday-offer', status: 'published', url: '/holiday-offer' },
  { id: 'p2', title: 'Scheduled maintenance FAQ', slug: 'maintenance-faq', status: 'published', url: '/maintenance-faq' },
  { id: 'p3', title: 'Driver check-in guide', slug: 'driver-check-in', status: 'draft', url: '/driver-check-in' },
]
const orgs = [{ id: 11, name: 'Acme Logistics' }, { id: 12, name: 'Northwind Haulage' }]

// The app resolves its API host from the git branch (see next.config.ts), so intercept every
// eonsfleet.io host: the harness must never reach a real backend.
export async function mockBackend(page, { scenario = 'normal' } = {}) {
  const calls = []
  await page.route(/^https?:\/\/([^/]*\.)?(eonsfleet\.io|mock\.local)\//, route => {
    const req = route.request()
    const url = new URL(req.url())
    const method = req.method()
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    const path = url.pathname.replace(/^.*?(\/admin|\/auth)/, '$1')
    if (method !== 'GET') calls.push({ method, path, body: req.postDataJSON?.() ?? null })
    if (path === '/auth/admin/me') return json({ data: user })
    const paged = data => json({ data, meta: { current_page: 1, last_page: 1, per_page: 15, total: data.length } })
    if (path === '/admin/announcements') {
      if (method === 'POST') return json({ data: { ...item(99, {}), ...req.postDataJSON(), id: 99 } }, 201)
      if (scenario === 'error') return json({ message: 'boom' }, 500)
      return paged(scenario === 'empty' ? [] : rows)
    }
    const one = path.match(/^\/admin\/announcements\/(\w+)$/)
    if (one) { const r = rows.find(x => String(x.id) === one[1]); return r ? json({ data: method === 'PATCH' ? { ...r, ...req.postDataJSON() } : r }) : json({ message: 'nf' }, 404) }
    if (/^\/admin\/announcements\/\w+\/(publish|archive|duplicate)$/.test(path)) return json({ data: rows[0] })
    if (path === '/admin/pages') {
      if (method === 'POST') { const b = req.postDataJSON(); return json({ data: { id: 'p-new', ...b, url: `/${b.slug}` } }, 201) }
      const q = (url.searchParams.get('q') ?? '').toLowerCase()
      return paged(pages.filter(p => p.title.toLowerCase().includes(q)))
    }
    if (path === '/admin/organizations') return paged(orgs)
    return json({ data: [] })
  })
  return calls
}
