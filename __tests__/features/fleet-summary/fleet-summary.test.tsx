import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FleetSummary } from '@/features/fleet-summary/components/FleetSummary'
import { api } from '@/lib/api/client'
import { canAccessNavigation, getRouteItem } from '@/lib/navigation'

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(window.location.search) }))
vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn() } }))

const connectivity = { online: 8, delayed: 1, signal_lost: 4, offline: 2, dormant: 1, not_connected: 0 }
const counts = { total_assets: 17, without_tracker: 1, online: 13, offline: 3, offline_percentage: 18.8 }
const respond = (data: object) => vi.mocked(api.get).mockResolvedValue({ data: { data: {
  source: 'live', date: '2026-12-21', captured_at: '2026-12-21T12:00:00+01:00',
  totals: { ...counts, organizations: 1 },
  organizations: [{ organization: { identifier: 9044597, name: 'Subcity', status: 'active', is_sandbox: false }, ...counts, connectivity }],
  meta: { page: 1, per_page: 25, total: 1, last_page: 1 },
  ...data,
} } })

const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><FleetSummary /></QueryClientProvider>)
const lastParams = () => vi.mocked(api.get).mock.lastCall?.[1]?.params as Record<string, unknown>

describe('fleet summary', () => {
  beforeEach(() => { vi.mocked(api.get).mockReset(); window.history.replaceState(null, '', '/fleet-summary') })

  it('asks for live figures, worst offline first, and links each organization', async () => {
    respond({})
    show()
    expect((await screen.findByRole('link', { name: 'Subcity' })).getAttribute('href')).toBe('/organizations/9044597')
    expect(screen.getAllByText('18.8%').length).toBeGreaterThan(0)
    expect(lastParams()).toMatchObject({ sort: 'offline_percentage', direction: 'desc', page: 1, per_page: 25 })
    expect(lastParams().date).toBeUndefined()
  })

  it('takes filters from the address bar and ignores invalid ones', async () => {
    window.history.replaceState(null, '', '/fleet-summary?q=sub&date=2026-01-05&sort=secret&sandbox=1')
    respond({ source: 'snapshot', date: '2026-01-05', captured_at: null, organizations: [] })
    show()
    await screen.findByText('There are no figures for this day.')
    expect(lastParams()).toMatchObject({ search: 'sub', date: '2026-01-05', sort: 'offline_percentage', include_sandbox: 1 })
    expect(screen.getByRole('button', { name: /export csv/i })).toBeDisabled()
  })

  it('exports with the filters on screen', async () => {
    window.history.replaceState(null, '', '/fleet-summary?status=active&sort=name')
    respond({})
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    show()
    await screen.findByRole('link', { name: 'Subcity' })
    fireEvent.click(screen.getByRole('button', { name: /export csv/i }))
    await waitFor(() => expect(vi.mocked(api.get)).toHaveBeenLastCalledWith('/admins/analytics/fleet-summary/export', expect.objectContaining({ responseType: 'blob', params: expect.objectContaining({ status: 'active', sort: 'name', direction: 'asc' }) })))
  })

  it('is open to admins who may view organizations', () => {
    const item = getRouteItem('/fleet-summary')!
    const user = (permissions: string[]) => ({ id: '1', name: 'T', email: 't@example.com', avatar: null, last_login: null, role: 'custom', permissions })
    expect(canAccessNavigation(user(['admin.organizations.view']), item)).toBe(true)
    expect(canAccessNavigation(user([]), item)).toBe(false)
  })
})
