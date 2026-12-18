// End-to-end check of the announcement admin against the mocked EA-97 contract, with screenshots.
// Usage: node scripts/visual/wizard.mjs <outDir>
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { BASE, mockBackend } from './mock.mjs'

const out = process.argv[2] ?? '.'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
await ctx.addCookies([{ name: 'eonsfleet-token', value: 'test-token', url: BASE }])
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
page.on('console', m => { if (m.type() === 'error' && !/WebSocket|pusher|favicon|status of 4(09|22)/i.test(m.text())) errors.push(`console: ${m.text()}`) })
page.on('dialog', d => { errors.push(`native ${d.type()} dialog opened: ${d.message()}`); d.dismiss() })
const { calls, db } = await mockBackend(page)
const shot = name => page.screenshot({ path: `${out}/${name}.png`, fullPage: true })
const results = []
const check = (name, fn) => fn().then(() => results.push(`ok   ${name}`), e => results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`))
const go = async (path, ready) => {
  for (let i = 0; i < 3; i++) {
    try { await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' }); if (!ready) return; await ready.waitFor({ timeout: 10000 }); return }
    catch (e) { if (i === 2) throw e; await page.waitForTimeout(1500) }   // a dev recompile can leave a load blank
  }
}
const sent = (method, re) => calls.filter(c => c.method === method && re.test(c.path))

// ─── A. Public announcement: content, placement, media, new page, schedule ─────
await go('/announcements/new', page.getByLabel('Title'))

await check('publishing an empty form is blocked and shows what is missing', async () => {
  await page.getByRole('button', { name: 'Publish now' }).click()
  await page.getByText('Add a title.').first().waitFor()
  assert.equal(sent('POST', /announcements$/).length, 0)
})
await page.getByLabel('Title').fill('Holiday fleet offer')
await page.getByLabel(/Short summary/).fill('Save 20% on tracker installs.')
const editor = page.getByRole('textbox', { name: 'Main message' })
await editor.click()
await page.keyboard.type('Book before January.')
await page.getByRole('button', { name: 'Bold', exact: true }).click()
await page.keyboard.type(' Limited time.')

await check('link button opens an in-app modal and rejects unsafe addresses', async () => {
  await editor.click(); await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: 'Add link', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add link' })
  await dialog.getByLabel('Address').fill('javascript:alert(1)')
  await dialog.getByLabel('Link text').fill('Terms')
  await dialog.getByRole('button', { name: 'Add link' }).click()
  await dialog.getByRole('alert').waitFor()
  await dialog.getByLabel('Address').fill('https://example.com/terms')
  await dialog.getByRole('button', { name: 'Add link' }).click()
  await dialog.waitFor({ state: 'hidden' })
  await page.locator('article a[href="https://example.com/terms"]').waitFor()
})

await page.getByRole('checkbox', { name: 'Hero banner' }).check()
await page.getByRole('checkbox', { name: 'Featured' }).check()

await check('media needs a saved draft; saving creates it once', async () => {
  await page.getByRole('button', { name: 'Save draft to continue' }).click()
  await page.getByLabel('File').waitFor()
  const creates = sent('POST', /\/admin\/announcements$/)
  assert.equal(creates.length, 1)
  assert.equal(creates[0].body.visibility, 'public')
  for (const k of ['organization_id', 'audience', 'requires_acknowledgement', 'placements']) assert.ok(!(k in creates[0].body), `public draft must not send ${k}`)
})

await check('image upload requires alt text, then uploads with variant + alt', async () => {
  await page.getByLabel('File').setInputFiles({ name: 'banner.png', mimeType: 'image/png', buffer: PNG })
  await page.getByRole('button', { name: 'Upload' }).click()
  await page.getByText(/alt text/i).first().waitFor()
  await page.getByLabel('Alternative text').fill('A fleet of delivery vans')
  await page.getByRole('button', { name: 'Upload' }).click()
  await page.getByText('Alt: A fleet of delivery vans').waitFor()
  const up = sent('POST', /\/media$/).at(-1)
  assert.equal(up.multipart.variant, 'desktop')
  assert.equal(up.multipart.alt_text, 'A fleet of delivery vans')
})
await check('unsupported and oversized files are rejected before upload', async () => {
  await page.getByLabel('File').setInputFiles({ name: 'x.gif', mimeType: 'image/gif', buffer: PNG })
  await page.getByRole('button', { name: 'Upload' }).click()
  await page.getByText(/not supported/).waitFor()
  await page.getByLabel('File').setInputFiles({ name: 'big.mp4', mimeType: 'video/mp4', buffer: Buffer.alloc(18 * 1024 * 1024 + 10) })
  await page.getByRole('button', { name: 'Upload' }).click()
  await page.getByText(/18 MB/).first().waitFor()
  assert.equal(sent('POST', /\/media$/).length, 1)
})
await check('uploaded image shows in the hero preview', async () => {
  await page.getByLabel('Showing as').selectOption('hero_banner')
  await page.locator('[style*="background-image"]').first().waitFor()
})

// Create a new page for the CTA: no URL anywhere.
await page.getByRole('button', { name: 'Create a new page' }).click()
await page.getByLabel('Page title').fill('Holiday Offer — Details!')
await check('slug is derived from the title', async () => assert.equal(await page.getByLabel('URL slug').inputValue(), 'holiday-offer-details'))
await page.getByRole('textbox', { name: 'Page content' }).click()
await page.keyboard.type('Everything you need to know.')
await shot('1-new-page-panel')
await page.getByRole('button', { name: /Create page & use it/ }).click()
await check('new page is created on the draft and linked with no URL and no separate CTA call', async () => {
  await page.getByRole('group', { name: 'Edit information page' }).waitFor()   // stays open so media can be added
  const create = sent('POST', /\/pages$/)[0]
  assert.equal(create.body.slug, 'holiday-offer-details')
  assert.ok(!('url' in create.body))
  assert.match(create.path, /announcements\/100\/pages$/)
  assert.equal(sent('PUT', /\/cta$/).length, 0)
})
await check('page media is managed on the page', async () => {
  const group = page.getByRole('group', { name: 'Edit information page' })
  await group.getByLabel('File').setInputFiles({ name: 'page.png', mimeType: 'image/png', buffer: PNG })
  await group.getByLabel('Alternative text').fill('Offer details')
  await group.getByRole('button', { name: 'Upload' }).click()
  await group.getByText('Alt: Offer details').waitFor()
  assert.match(sent('POST', /\/media$/).at(-1).path, /announcements\/100\/pages\/pn\d+\/media$/)
  await group.getByRole('button', { name: 'Close', exact: true }).click()
  await page.getByText('/holiday-offer-details').first().waitFor()
})

await page.getByLabel('Publish at').fill('2099-01-10T09:00')
await page.getByLabel('Expires at (optional)').fill('2099-02-10T09:00')
await page.getByLabel('Showing as').selectOption('hero_banner')
await page.getByRole('button', { name: 'mobile' }).click()
await page.waitForTimeout(400)
await shot('2-complete-mobile-hero-preview')
await check('ready panel is satisfied', async () => await page.getByText('Everything required is filled in.').waitFor())
await page.getByRole('button', { name: 'Schedule' }).click()
await check('schedule updates the same draft, saves placements, then publishes with no body', async () => {
  await page.waitForURL('**/announcements')
  assert.equal(sent('POST', /\/admin\/announcements$/).length, 1, 'draft must be created only once')
  const patch = sent('PATCH', /announcements\/100$/).at(-1)
  assert.match(patch.body.publish_at, /^2099-01-10/)
  const placements = sent('PUT', /announcements\/100\/placements$/).at(-1)
  assert.deepEqual(placements.body.placements, [{ placement: 'hero_banner', display_order: 0, is_featured: true }])
  const pub = sent('POST', /announcements\/100\/publish$/)[0]
  assert.equal(pub.body, null)
  assert.equal(db.find(a => a.id === 100).status, 'scheduled')
})

// ─── B. Organization-specific operational announcement ─────────────────────────
await go('/announcements/new', page.getByLabel('Title'))
await page.getByLabel('Type', { exact: true }).selectOption('operational_announcement')
await check('operational type forces organization visibility', async () => {
  assert.equal(await page.getByLabel('Who can see it').inputValue(), 'organization_specific')
  assert.equal(await page.locator('#a-vis option[value="public"]').isDisabled(), true)
})
await page.getByLabel('Title').fill('Driver check-in')
await page.getByLabel(/Short summary/).fill('New check-in steps.')
await page.getByRole('textbox', { name: 'Main message' }).click()
await page.keyboard.type('Please complete the new check-in.')
await check('audience is required and explicit', async () => {
  await page.getByRole('button', { name: 'Publish now' }).click()
  await page.getByText('Select the organization to target.').first().waitFor()
})
await page.getByRole('button', { name: 'Select an organization' }).click()
await page.getByRole('button', { name: 'Acme Logistics' }).click()
await page.getByText('Nothing is selected, so nobody would see it.').waitFor()
await page.getByRole('radio', { name: 'Selected roles or people' }).click()
await page.getByLabel('driver').check()
await page.getByRole('button', { name: 'Add a person' }).click()
await page.getByRole('button', { name: /Ada Obi/ }).click()
await page.getByLabel('Require acknowledgement').check()
await shot('3-org-audience')
await page.getByRole('button', { name: 'Publish now' }).click()
await check('payload carries organization_id and a selected audience of ids', async () => {
  await page.waitForURL('**/announcements')
  const create = sent('POST', /\/admin\/announcements$/).at(-1)
  assert.equal(create.body.organization_id, '11')
  assert.deepEqual(create.body.audience, { mode: 'selected', role_ids: [2], user_ids: [21], cluster_ids: [] })
  assert.equal(create.body.requires_acknowledgement, true)
  assert.ok(!create.body.placements)
})

// ─── C. Existing page: draft is saved first, then the CTA is set by id ─────────
await go('/announcements/new', page.getByLabel('Title'))
await page.getByRole('button', { name: 'Use an existing page' }).click()
await check('choosing a page without a title is blocked', async () => { await page.getByText('Add a title first, then continue.').waitFor() })
await page.getByLabel('Title').fill('Maintenance notice')
await page.getByRole('button', { name: 'Use an existing page' }).click()
await page.getByLabel('Search pages').fill('maint')
await page.getByRole('button', { name: /Holiday offer details/ }).waitFor({ state: 'hidden' })   // debounced search has narrowed the list
await check('existing pages are searched on the draft and selected by id', async () => {
  await page.getByRole('button', { name: /Scheduled maintenance FAQ/ }).click()
  await page.getByText('/maintenance-faq').first().waitFor()
  const cta = sent('PUT', /\/cta$/).at(-1)
  assert.equal(cta.body.information_page_id, 'p2')
  assert.ok(sent('GET', /\/pages$/).some(c => c.query.q === 'maint'))
})
await check('page link can be removed', async () => {
  await page.getByRole('button', { name: 'Remove the page link' }).click()
  await page.getByText('No button.').waitFor()
  assert.equal(sent('PUT', /\/cta$/).at(-1).body.information_page_id, null)
})

// ─── D. Details and metrics ────────────────────────────────────────────────────
await go('/announcements/1', page.getByRole('heading', { name: 'Performance' }))
await check('public announcements show performance; a date range is sent as UTC dates', async () => {
  await page.getByText('1,500').first().waitFor()
  await page.getByLabel('From', { exact: true }).fill('2026-12-01'); await page.getByLabel('To', { exact: true }).fill('2026-12-10')
  await page.getByRole('button', { name: 'Apply' }).click()
  await page.getByText('120').first().waitFor()
  const q = sent('GET', /announcements\/1\/performance$/).at(-1).query
  assert.deepEqual(q, { from: '2026-12-01', to: '2026-12-10' })
  await page.getByText('Not measurable').waitFor()
})
await go('/announcements/1', page.getByRole('heading', { name: 'Performance' }))
await shot('4-performance')
await go('/announcements/3', page.getByRole('heading', { name: 'Engagement' }))
await check('private announcements show engagement and delivery', async () => {
  await page.getByText('Intended recipients').waitFor()
  await page.getByText('Outstanding acknowledgements:').waitFor()
  await page.getByText('Notification delivery').waitFor()
  assert.equal(sent('GET', /announcements\/3\/engagement$/).length >= 1, true)
})
await shot('5-engagement')
await go('/announcements/7', page.getByRole('heading', { name: 'Engagement' }))
await check('pre-snapshot announcements say counts are unavailable instead of showing zeros', async () => {
  await page.getByText(/published before recipients were recorded/).waitFor()
})
await go('/announcements/2', page.getByText('Metrics appear once'))

// ─── E. Lifecycle states in the editor ─────────────────────────────────────────
await go('/announcements/2/edit', page.getByRole('button', { name: 'Unschedule' }))
await check('scheduled announcement is read-only until unscheduled', async () => {
  assert.equal(await page.getByLabel('Title').isDisabled(), true)
  await page.getByRole('button', { name: 'Unschedule' }).click()
  await page.getByText('Back to draft').waitFor()
  await page.waitForFunction(() => !document.querySelector('#a-title').disabled)
  assert.equal(sent('POST', /announcements\/2\/unschedule$/).length, 1)
})
await go('/announcements/6/edit', page.getByText('Scheduled publication failed'))
await check('a failed scheduled publication is surfaced with its reason', async () => { await page.getByText('The linked page no longer has content.').waitFor() })
await go('/announcements/1/edit', page.getByRole('button', { name: 'Make a copy' }))
await check('published announcements are read-only and can be copied', async () => {
  assert.equal(await page.getByLabel('Title').isDisabled(), true)
  await page.getByRole('button', { name: 'Make a copy' }).click()
  await page.waitForURL(/announcements\/\d+\/edit/)
  assert.equal(sent('POST', /announcements\/1\/copies$/).length, 1)
})

// ─── F. Sanitizer ──────────────────────────────────────────────────────────────
await go('/announcements/5/edit', page.getByText('good').first())
await check('hostile HTML is neutralised in the preview', async () => {
  const html = await page.locator('article').innerHTML()
  for (const bad of ['<script', 'onerror', 'onclick', 'javascript:', '<iframe', '<img']) assert.ok(!html.includes(bad), `found ${bad}`)
  assert.ok(html.includes('rel="noopener noreferrer nofollow"'))
  assert.equal(await page.evaluate(() => window.__xss), undefined)
})

// ─── G. List actions ───────────────────────────────────────────────────────────
await go('/announcements', page.getByText('Holiday fleet offer').first())
await check('list: archive asks for confirmation then calls the API', async () => {
  await page.getByRole('button', { name: 'Archive Hostile content' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Archive' }).click()
  await page.locator('tr', { hasText: 'Hostile content' }).getByText('Archived').waitFor()
  assert.equal(sent('POST', /announcements\/5\/archive$/).length, 1)
})
await check('list: copy creates a new draft', async () => {
  await page.getByRole('button', { name: 'Copy Old policy' }).click()
  await page.waitForTimeout(400)
  assert.equal(sent('POST', /announcements\/6\/copies$/).length, 1)
})
await check('list: publish a draft', async () => {
  const before = sent('POST', /\/publish$/).length
  await page.getByRole('button', { name: 'Publish Old policy' }).first().click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Publish' }).click()
  await page.waitForTimeout(400)
  assert.equal(sent('POST', /\/publish$/).length, before + 1)
})
await shot('6-list')

console.log(results.join('\n'))
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors')
await browser.close()
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0)
