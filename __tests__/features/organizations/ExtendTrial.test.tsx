import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ExtendTrial } from '@/features/organizations/components/ExtendTrial'
import { extendFreeTrial } from '@/features/subscriptions/api'
import type { Organization } from '@/types/api'

const auth = vi.hoisted(() => ({ role: 'support' }))

vi.mock('@/features/subscriptions/api', () => ({ extendFreeTrial: vi.fn().mockResolvedValue(undefined) }))
vi.mock('@/stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { role: auth.role } }),
}))

const org = (free_trial: unknown) =>
  ({ id: '3', identifier: '4411', name: 'Acme', current_plan: { free_trial } }) as unknown as Organization

const running = { active: true, ends_at: '2027-01-15T14:00:00+01:00', extended: false }

const show = (value: Organization) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ExtendTrial org={value} />
    </QueryClientProvider>
  )

describe('ExtendTrial', () => {
  beforeEach(() => {
    auth.role = 'support'
    vi.mocked(extendFreeTrial).mockClear()
  })

  it('sends the days and reason once the reason is long enough', async () => {
    show(org(running))
    fireEvent.click(screen.getByRole('button', { name: 'Extend trial' }))
    const submit = screen.getByRole('button', { name: 'Extend trial' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)

    fireEvent.change(screen.getByLabelText('Reason'), { target: { value: 'Waiting for trackers' } })
    fireEvent.click(submit)

    await waitFor(() =>
      expect(extendFreeTrial).toHaveBeenCalledWith('4411', { days: 7, reason: 'Waiting for trackers' })
    )
  })

  it('cannot be used a second time', () => {
    show(org({ ...running, extended: true }))
    expect((screen.getByRole('button', { name: 'Trial already extended' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it.each([
    ['finance', running],
    ['support', { ...running, active: false }],
    ['support', null],
  ])('is hidden for %s with trial %o', (role, trial) => {
    auth.role = role
    show(org(trial))
    expect(screen.queryByRole('button')).toBeNull()
  })
})
