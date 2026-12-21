import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/api/client', () => ({ api: {} }))

import { normalizeVehicle } from '@/features/vehicles/api'

// Shape of GET /admin/vehicles/{id}: location sits in relationships.current_location, flat.
const detail = (location: Record<string, unknown> | null) => ({
  id: '2',
  attributes: { registration_number: 'epe98hm', last_packet_received_at: '2026-12-21T10:19:32+01:00' },
  relationships: { current_location: location },
}) as never

const live = {
  latitude: 6.583085, longitude: 3.2338283, speed: 0, heading: 170,
  timestamp_utc: '2026-12-21T08:19:32.000000Z', timestamp_local: '2026-12-21T09:19:32+01:00', gps_datetime: '2026-12-21T09:19:32+01:00',
}

describe('vehicle current location', () => {
  it('reads coordinates and the recorded time from the detail response', () => {
    const loc = normalizeVehicle(detail(live)).current_location
    expect(loc).toMatchObject({ latitude: 6.583085, longitude: 3.2338283, speed: 0, heading: 170 })
    expect(loc?.timestamp).toBe('2026-12-21T08:19:32.000000Z')
  })
  it('falls back through gps_datetime and timestamp_local', () => {
    expect(normalizeVehicle(detail({ ...live, timestamp_utc: undefined })).current_location?.timestamp).toBe('2026-12-21T09:19:32+01:00')
    expect(normalizeVehicle(detail({ ...live, timestamp_utc: undefined, gps_datetime: undefined })).current_location?.timestamp).toBe('2026-12-21T09:19:32+01:00')
  })
  it('still honours the older `timestamp` field', () => {
    expect(normalizeVehicle(detail({ ...live, timestamp: '2026-01-01T00:00:00Z' })).current_location?.timestamp).toBe('2026-01-01T00:00:00Z')
  })
  it('keeps null speed as null, not zero', () => {
    expect(normalizeVehicle(detail({ ...live, speed: null })).current_location?.speed).toBeNull()
  })
  it('has no location when coordinates are missing', () => {
    expect(normalizeVehicle(detail({ ...live, latitude: null })).current_location).toBeNull()
  })
})
