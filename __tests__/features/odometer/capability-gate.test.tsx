import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type { AdminUser } from '@/types/api'

const get = vi.fn()
vi.mock('@/lib/api/client', () => ({ api: { get: (...a: unknown[]) => get(...a) } }))
const replace = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  usePathname: () => '/odometer-reviews',
  useSearchParams: () => new URLSearchParams(),
}))

import { useOdometerLedger } from '@/features/odometer/useOdometerLedger'
import { OdometerReviewsWorkspace } from '@/features/odometer/components/OdometerReviewsWorkspace'
import { canAccessNavigation, getRouteItem } from '@/lib/navigation'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
)
const capability = (value: unknown) => get.mockImplementation((url: string) =>
  url === '/admin/odometer-capability' ? Promise.resolve({ data: { data: { odometer_ledger: value }, status: 200 } }) : Promise.resolve({ data: { data: [], pagination: {} } }))
const failing = () => get.mockImplementation((url: string) =>
  url === '/admin/odometer-capability' ? Promise.reject({ response: { status: 404 } }) : Promise.resolve({ data: {} }))
const ledgerCalls = () => get.mock.calls.filter(([url]) => String(url).startsWith('/admin/odometer-') && url !== '/admin/odometer-capability')

const support = { id: 1, role: 'support', permissions: [] } as unknown as AdminUser

describe('odometer capability', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('is hidden while loading, then on only for an explicit true', async () => {
    capability(true)
    const { result } = renderHook(() => useOdometerLedger(), { wrapper })
    expect(result.current).toEqual({ enabled: false, isLoading: true })
    await waitFor(() => expect(result.current).toEqual({ enabled: true, isLoading: false }))
  })

  it('is off when the backend says false, and when the request fails', async () => {
    capability(false)
    const off = renderHook(() => useOdometerLedger(), { wrapper })
    await waitFor(() => expect(off.result.current.isLoading).toBe(false))
    expect(off.result.current.enabled).toBe(false)

    failing()
    const broken = renderHook(() => useOdometerLedger(), { wrapper })
    await waitFor(() => expect(broken.result.current.isLoading).toBe(false))
    expect(broken.result.current.enabled).toBe(false)
  })

  it('shows the Odometer reviews menu item only when the ledger is on', () => {
    const item = getRouteItem('/odometer-reviews')!
    expect(canAccessNavigation(support, item, { odometer_ledger: false })).toBe(false)
    expect(canAccessNavigation(support, item, { odometer_ledger: true })).toBe(true)
    // Other items are unaffected by the capability.
    expect(canAccessNavigation(support, getRouteItem('/notifications')!, { odometer_ledger: false })).toBe(true)
  })

  it('off: the reviews page redirects to the dashboard and asks the ledger for nothing', async () => {
    capability(false)
    render(<OdometerReviewsWorkspace />, { wrapper })
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'))
    expect(screen.queryByText('Dashboard readings flagged for support review.')).not.toBeInTheDocument()
    expect(ledgerCalls()).toHaveLength(0)
  })

  it('request failing: the reviews page behaves as off', async () => {
    failing()
    render(<OdometerReviewsWorkspace />, { wrapper })
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/dashboard'))
    expect(ledgerCalls()).toHaveLength(0)
  })

  it('on: the reviews page renders and loads the reviews as before', async () => {
    capability(true)
    render(<OdometerReviewsWorkspace />, { wrapper })
    expect(await screen.findByText('Dashboard readings flagged for support review.')).toBeInTheDocument()
    await waitFor(() => expect(ledgerCalls().length).toBeGreaterThan(0))
    expect(replace).not.toHaveBeenCalled()
  })
})
