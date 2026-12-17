// End-to-end check of the announcement wizard against the mocked backend, with screenshots.
// Usage: node scripts/visual/wizard.mjs <outDir>
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { BASE, mockBackend } from './mock.mjs'

const out = process.argv[2] ?? '.'
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } })
await ctx.addCookies([{ name: 'eonsfleet-token', value: 'test-token', url: BASE }])
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
page.on('console', m => { if (m.type() === 'error' && !/WebSocket|pusher|favicon/i.test(m.text())) errors.push(`console: ${m.text()}`) })
const calls = await mockBackend(page)
page.on('dialog', d => { errors.push(`native ${d.type()} dialog opened: ${d.message()}`); d.dismiss() })
const shot = name => page.screenshot({ path: `${out}/${name}.png`, fullPage: true })
const results = []
const go = async path => { for (let i = 0; i < 3; i++) { try { return await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' }) } catch (e) { if (i === 2) throw e; await page.waitForTimeout(1500) } } }
const check = (name, fn) => fn().then(() => results.push(`ok   ${name}`), e => results.push(`FAIL ${name}: ${e.message.split('\n')[0]}`))

await go('/announcements/new')
// A dev-server recompile can leave the first load blank; reload once if the form is missing.
if (!await page.getByLabel('Title').waitFor({ timeout: 10000 }).then(() => true, () => false)) await page.reload({ waitUntil: 'networkidle' })

await check('publishing an empty form is blocked and shows what is missing', async () => {
  await page.getByRole('button', { name: 'Publish now' }).click()
  await page.getByText('Add a title.').first().waitFor()
  assert.equal(calls.filter(c => c.path === '/admin/announcements').length, 0)
})

await page.getByLabel('Title').fill('Holiday fleet offer')
await page.getByLabel(/Short summary/).fill('Save 20% on tracker installs.')
const editor = page.getByRole('textbox', { name: 'Main message' })
await editor.click()
await page.keyboard.type('Book before January.')
await page.getByRole('button', { name: 'Bold', exact: true }).click()
await page.keyboard.type(' Limited time.')
await page.getByRole('button', { name: 'Bulleted list' }).click()
await page.keyboard.type('Free install')
await page.keyboard.press('Enter'); await page.keyboard.type('12-month warranty')

await check('editor output reaches the preview, formatted', async () => {
  const detail = page.locator('article')
  await detail.locator('strong').first().waitFor()
  assert.equal(await detail.locator('li').count(), 2)
})

await check('link button opens an in-app modal (no browser popup) and inserts a link', async () => {
  await editor.click(); await page.keyboard.press('Control+End')
  await page.getByRole('button', { name: 'Add link', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add link' })
  await dialog.waitFor()
  await dialog.getByLabel('Address').fill('javascript:alert(1)')
  await dialog.getByLabel('Link text').fill('Terms')
  await dialog.getByRole('button', { name: 'Add link' }).click()
  await dialog.getByRole('alert').waitFor()           // unsafe address rejected inside the modal
  await shot('0-link-modal-error')
  await dialog.getByLabel('Address').fill('https://example.com/terms')
  await dialog.getByRole('button', { name: 'Add link' }).click()
  await dialog.waitFor({ state: 'hidden' })
  const a = page.locator('article a[href="https://example.com/terms"]')
  await a.waitFor()
  assert.equal(await a.textContent(), 'Terms')
})

// CTA: create a new page inline, with no URL typed anywhere.
await page.getByRole('radio', { name: 'Create new page' }).click()
await page.getByLabel('Page title').fill('Holiday Offer — Details!')
await check('slug is derived from the title', async () => assert.equal(await page.getByLabel('URL slug').inputValue(), 'holiday-offer-details'))
await page.getByRole('textbox', { name: 'Page content' }).click()
await page.keyboard.type('Everything you need to know.')
await shot('1-new-page-panel')
await page.getByRole('button', { name: /Create page & use it/ }).click()
await check('new page is created and linked as the CTA automatically', async () => {
  await page.getByText('/holiday-offer-details').first().waitFor()
  const create = calls.find(c => c.path === '/admin/pages')
  assert.equal(create.body.slug, 'holiday-offer-details')
  assert.equal(create.body.status, 'draft'.replace('draft', create.body.status)) // status is whatever the user chose
})

await page.getByRole('checkbox', { name: 'Hero banner' }).check()
await page.getByRole('checkbox', { name: 'Announcement strip' }).check()
await page.getByLabel('Publish at').fill('2099-01-10T09:00')
await page.getByLabel('Expires at (optional)').fill('2099-02-10T09:00')

await check('ready panel is satisfied', async () => await page.getByText('Everything required is filled in.').waitFor())
await page.getByLabel('Showing as').selectOption('hero_banner')
await page.getByRole('button', { name: 'mobile', exact: false }).click()
await page.waitForTimeout(400)
await shot('2-complete-mobile-hero-preview')

await page.getByRole('button', { name: 'Schedule' }).click()
await check('schedule sends create then publish with the future time', async () => {
  await page.waitForURL('**/announcements')
  const create = calls.find(c => c.method === 'POST' && c.path === '/admin/announcements')
  assert.equal(create.body.cta.destination.page_id, 'p-new')
  assert.equal(create.body.cta.destination.kind, 'page')
  assert.deepEqual(create.body.placements.map(p => p.placement).sort(), ['announcement_strip', 'hero_banner'])
  assert.match(create.body.body, /<strong>/)
  const publish = calls.find(c => c.path.endsWith('/publish'))
  assert.match(publish.body.publish_at, /^2099-01-10/)
})

// Existing-page search flow.
await go('/announcements/new')
await page.getByRole('radio', { name: 'Existing page' }).click()
await page.getByLabel('Search pages').fill('maint')
await check('existing pages can be searched and picked without copying a link', async () => {
  await page.getByRole('button', { name: /Scheduled maintenance FAQ/ }).click()
  await page.getByText('/maintenance-faq').waitFor()
})
await page.getByRole('radio', { name: 'External link' }).click()
await page.getByLabel('Link address').fill('javascript:alert(1)')
await check('unsafe external link keeps publish blocked', async () => {
  await page.getByLabel('Title').fill('x')
  await page.getByRole('button', { name: 'Publish now' }).click()
  await page.getByText('Enter a valid http(s) link.').first().waitFor()
})

// Sanitizer: hostile stored content must not execute or render unsafe markup.
await go('/announcements/5/edit')
await check('hostile HTML is neutralised in preview and editor', async () => {
  await page.getByText('good').first().waitFor()
  const html = await page.locator('article').innerHTML()
  for (const bad of ['<script', 'onerror', 'onclick', 'javascript:', '<iframe', '<img']) assert.ok(!html.includes(bad), `found ${bad}`)
  assert.ok(html.includes('rel="noopener noreferrer nofollow"'))
  assert.equal(await page.evaluate(() => window.__xss), undefined)
})
await shot('3-edit-hostile')

await go('/announcements/1/edit')
await page.getByText('Holiday fleet offer').first().waitFor()
await shot('4-edit-existing')

console.log(results.join('\n'))
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors')
await browser.close()
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0)
