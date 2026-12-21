import { describe, expect, it } from 'vitest'
import { formatMinutes, normalizeConnectivity, previewSentence, resolveConnectivityState } from '@/lib/connectivity'

describe('connectivity helpers', () => {
  it('formats minutes, hours and days', () => {
    expect(formatMinutes(2)).toBe('2 min')
    expect(formatMinutes(120)).toBe('2 h')
    expect(formatMinutes(1440)).toBe('1 day')
  })
  it('builds the preview sentence', () => {
    expect(previewSentence({ delayed_after_minutes: 2, signal_lost_after_minutes: 10, offline_after_minutes: 120 }, 30))
      .toBe('Online up to 2 min, Delayed to 10 min, Signal lost to 2 h (still online), then Offline; Dormant after 30 days')
  })
  it('ignores missing or unknown connectivity and falls back', () => {
    expect(normalizeConnectivity(undefined)).toBeNull()
    expect(normalizeConnectivity({ state: 'weird' })).toBeNull()
    expect(resolveConnectivityState(null, { is_online: false })).toBe('offline')
    expect(resolveConnectivityState(null, { is_online: null })).toBeNull()
  })
})
