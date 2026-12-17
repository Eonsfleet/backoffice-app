// Visual-check harness: drives the real app in Chromium with the backend mocked.
// Usage: node scripts/visual/harness.mjs <path> <out.png> [--width=1440] [--dark] [--scenario=name]
import { chromium } from 'playwright'
import { BASE, mockBackend } from './mock.mjs'

const [path = '/announcements', out = 'shot.png', ...flags] = process.argv.slice(2)
const flag = (name, fallback) => flags.find(f => f.startsWith(`--${name}=`))?.split('=')[1] ?? fallback
const width = Number(flag('width', 1440))
const dark = flags.includes('--dark')
const scenario = flag('scenario', 'normal')

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width, height: 900 }, colorScheme: dark ? 'dark' : 'light' })
await ctx.addCookies([{ name: 'eonsfleet-token', value: 'test-token', url: BASE }])
const page = await ctx.newPage()
const errors = []
page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
page.on('console', m => { if (m.type() === 'error' && !/WebSocket|pusher|favicon/i.test(m.text())) errors.push(`console: ${m.text()}`) })

await mockBackend(page, { scenario })

await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })
await page.waitForTimeout(500)
await page.screenshot({ path: out, fullPage: true })
console.log(JSON.stringify({ out, url: page.url(), errors }, null, 2))
await browser.close()
