import { api } from '@/lib/api/client'
import { normalizeConnectivity } from '@/lib/connectivity'
import type { Vehicle, VehicleLocation, PaginatedResponse } from '@/types/api'
import type { ImportStartedResponse } from '@/features/imports/api'
import { normalizeEstimation } from './fuel-estimation'

export interface VehicleFilters {
  page?: number
  per_page?: number
  q?: string
  status?: string
  device_status?: string
  organization_id?: string | number
  has_device?: boolean
  view?: 'default' | 'map' | 'fuel'
}

export interface VehiclePayload {
  registration_number: string
  make?: string
  model?: string
  year?: number
  color?: string
  vin?: string
  fuel_type?: string
  fuel_capacity?: number
  fuel_capacity_unit?: string
  fuel_estimation_enabled?: boolean
  /** null clears the vehicle's own rate, so the make and model's typical figure applies. */
  estimated_liters_per_100km?: number | null
  estimated_idle_liters_per_hour?: number | null
  body_type?: string
  status?: string
  organization_id: string | number
}

// ─── Normalizer ───────────────────────────────────────────────────────────────

type RawDriver =
  | { id: number | string; name: string; avatar?: string | null; assigned_date?: string }
  | unknown[]

type RawLocation = {
  id: string
  attributes: {
    coordinates?: { latitude: number; longitude: number }
    speed?: number | null
    heading?: number | null
    altitude?: number | null
    accuracy?: number | null
    timestamp?: string | null
    timestamp_utc?: string | null
    gps_datetime?: string | null
    timestamp_local?: string | null
  }
} | null | unknown[]

type RawVehicle = {
  id: string
  attributes: Record<string, unknown>
  relationships: {
    organization?: {
      id: string
      attributes: { name: string; [key: string]: unknown }
    }
    current_driver?: RawDriver
    current_location?: RawLocation
  }
}

function normalizeLocation(raw: RawLocation): VehicleLocation | null {
  if (!raw || Array.isArray(raw)) return null
  const loc = raw as { id: string; attributes: Record<string, unknown> }
  const attrs = loc.attributes ?? (raw as Record<string, unknown>)
  const coords = attrs.coordinates as { latitude: number; longitude: number } | undefined
  const latitude = coords?.latitude ?? attrs.latitude
  const longitude = coords?.longitude ?? attrs.longitude
  if (latitude == null || longitude == null) return null
  if (!Number.isFinite(Number(latitude)) || !Number.isFinite(Number(longitude)) ||
      Math.abs(Number(latitude)) > 90 || Math.abs(Number(longitude)) > 180) return null
  return {
    latitude:  Number(latitude),
    longitude: Number(longitude),
    speed:     (attrs.speed as number) ?? null,
    heading:   ((attrs.heading ?? attrs.angle) as number) ?? null,
    altitude:  (attrs.altitude as number) ?? null,
    accuracy:  (attrs.accuracy as number) ?? null,
    // The position's own time first. The detail API names it timestamp_utc / gps_datetime /
    // timestamp_local; older shapes used timestamp. Packet and creation times are last resorts.
    timestamp: ((attrs.timestamp ?? attrs.timestamp_utc ?? attrs.gps_datetime ?? attrs.timestamp_local ?? attrs.last_packet_received_at ?? attrs.created_at) as string) ?? null,
  }
}

function normalizeDriver(raw: RawDriver): Vehicle['driver'] {
  if (!raw || Array.isArray(raw)) return null
  const d = raw as { id: number | string; name: string; avatar?: string | null; assigned_date?: string }
  return {
    id:            d.id,
    name:          d.name,
    avatar:        d.avatar ?? null,
    assigned_date: d.assigned_date,
  }
}

export function normalizeVehicle(raw: RawVehicle): Vehicle {
  const a = raw.attributes
  const rel = raw.relationships ?? {}

  const org = rel.organization
    ? {
        id:         rel.organization.id,
        name:       rel.organization.attributes.name as string,
        identifier: (rel.organization.attributes.identifier as string | number | undefined)?.toString(),
      }
    : null

  return {
    id:                  raw.id,
    plate_number:        (a.registration_number as string) ?? '',
    display_number:      (a.display_number as string) ?? null,
    make:                (a.make as string) ?? null,
    model:               (a.model as string) ?? null,
    year:                a.year ? Number(a.year) : null,
    color:               (a.color as string) ?? null,
    body_type:           (a.body_type as string) ?? null,
    fuel_type:           (a.fuel_type as string) ?? null,
    fuel_capacity:       (a.fuel_capacity as number) ?? null,
    fuel_capacity_unit:  (a.fuel_capacity_unit as string) ?? null,
    fuel_estimation:     normalizeEstimation(a.fuel_estimation),
    chasis_number:       (a.chasis_number as string) ?? null,
    image:               (a.image as string) ?? null,
    device_id:           (a.device_id as string) ?? null,
    device_connected:    (a.device_connected as boolean) ?? false,
    device_status:       ((a.device_status ?? a.deviceStatus) as string) ?? null,
    is_online:           (a.is_online as boolean | null) ?? null,
    connectivity:        normalizeConnectivity(a.connectivity),
    total_odometer:      (a.total_odometer as number) ?? null,
    last_odometer_value: (a.last_odometer_value as string) ?? null,
    status:              (a.status as string) ?? 'unknown',
    created_at:          (a.created_at as string) ?? undefined,
    deleted_at:          (a.deleted_at as string | null) ?? null,
    organization:        org,
    driver:              normalizeDriver(rel.current_driver as RawDriver),
    current_location:    normalizeLocation(rel.current_location as RawLocation) ?? normalizeLocation({
      id: String(raw.id),
      attributes: {
        coordinates: (a.location ?? a.coordinates) as { latitude: number; longitude: number } | undefined,
        speed: a.speed as number | null,
        timestamp: a.last_packet_received_at as string | null,
      },
    }),
  }
}

// ─── API calls ────────────────────────────────────────────────────────────────

export const listVehicles = async (
  params?: VehicleFilters
): Promise<PaginatedResponse<Vehicle>> => {
  const { data: res } = await api.get('/admin/vehicles', { params })
  const inner = res.data
  const raw: RawVehicle[] = inner?.vehicles ?? inner?.data ?? []
  const pg = inner?.pagination

  return {
    data: raw.map(normalizeVehicle),
    meta: {
      current_page: pg?.current   ?? 1,
      last_page:    pg?.lastPage  ?? 1,
      per_page:     pg?.perPage   ?? raw.length,
      total:        pg?.total     ?? raw.length,
    },
  }
}

export const listDeletedVehicles = async (
  params?: VehicleFilters
): Promise<PaginatedResponse<Vehicle>> => {
  const { data: res } = await api.get('/admin/vehicles/deleted', { params })
  const inner = res.data
  const raw: RawVehicle[] = inner?.vehicles ?? []
  const pg = inner?.pagination

  return {
    data: raw.map(normalizeVehicle),
    meta: {
      current_page: pg?.current   ?? 1,
      last_page:    pg?.lastPage  ?? 1,
      per_page:     pg?.perPage   ?? raw.length,
      total:        pg?.total     ?? raw.length,
    },
  }
}

export const restoreDeletedVehicles = async (ids: Array<string | number>): Promise<void> => {
  await api.post('/admin/vehicles/deleted/restore', { ids })
}

export const permanentlyDeleteVehicles = async (ids: Array<string | number>): Promise<void> => {
  await api.delete('/admin/vehicles/deleted/bulk', { data: { ids } })
}

export const getVehicle = async (id: string | number): Promise<Vehicle> => {
  const { data: res } = await api.get(`/admin/vehicles/${id}`)
  const raw = res.data?.vehicle ?? res.data
  // Single vehicle may be wrapped differently
  return normalizeVehicle(raw?.id ? raw : { id: String(id), attributes: raw, relationships: {} })
}

export const createVehicle = async (payload: VehiclePayload): Promise<Vehicle> => {
  const { data: res } = await api.post('/admin/vehicles', payload)
  return normalizeVehicle(res.data?.vehicle ?? res.data)
}

export const updateVehicle = async (
  id: string | number,
  payload: Partial<VehiclePayload>
): Promise<Vehicle> => {
  const { data: res } = await api.patch(`/admin/vehicles/${id}`, payload)
  return normalizeVehicle(res.data?.vehicle ?? res.data)
}

export const deleteVehicle = async (id: string | number): Promise<void> => {
  await api.delete(`/admin/vehicles/${id}`)
}

export const assignDeviceToVehicle = async (
  vehicleId: string | number,
  deviceImei: string
): Promise<Vehicle> => {
  const { data: res } = await api.put(`/admin/vehicles/${vehicleId}/assign-device`, { device_id: deviceImei })
  return normalizeVehicle(res.data?.vehicle ?? res.data)
}

export const unassignDeviceFromVehicle = async (vehicleId: string | number): Promise<void> => {
  await api.post(`/admin/vehicles/${vehicleId}/unassign-device`)
}

export interface VehicleDriverAssignment {
  id?: string | number
  user_id?: string | number
  vehicle_id?: string | number
  driver_name?: string
  driver_email?: string
  assigned_date?: string | null
  deassigned_date?: string | null
}

export interface VehicleTripContext {
  id?: string | number
  status?: string
  start_location?: unknown
  end_location?: unknown
  actual_start_time?: string | null
  actual_end_time?: string | null
  [key: string]: unknown
}

export interface VehicleSensorHealth {
  health_score?: number
  anomaly_count?: number
  status?: string
  sensors?: Array<{
    name: string
    health_score?: number
    status?: string
    description?: string
    suggested_action?: string | null
    anomalies?: string[]
    suggested_actions?: string[]
  }>
}

export interface VehiclePlaybackResult {
  data: Array<{
    latitude: number
    longitude: number
    speed?: number | null
    timestamp?: string
    [key: string]: unknown
  }>
  meta?: {
    total?: number
    metrics?: Record<string, unknown>
    [key: string]: unknown
  }
}

export const getVehicleCurrentLocation = async (
  vehicleId: string | number
): Promise<Vehicle> => {
  const { data: res } = await api.get(`/admin/vehicles/${vehicleId}/location/current`)
  const raw = res.data
  return normalizeVehicle(raw?.id ? raw : { id: String(vehicleId), attributes: raw, relationships: {} })
}

export const getVehicleCurrentDriver = async (
  vehicleId: string | number
): Promise<VehicleDriverAssignment | null> => {
  const { data: res } = await api.get(`/admin/vehicles/${vehicleId}/current-driver`)
  return res.data ?? null
}

export const getVehicleCurrentTrip = async (
  vehicleId: string | number
): Promise<VehicleTripContext | null> => {
  const { data: res } = await api.get(`/admin/vehicles/${vehicleId}/current-trip`)
  const raw = res.data
  return raw?.attributes ? { id: raw.id, ...raw.attributes, ...(raw.relationships ?? {}) } : raw ?? null
}

export const getVehicleSensorHealth = async (
  vehicleId: string | number
): Promise<VehicleSensorHealth> => {
  const { data: res } = await api.get(`/admin/vehicles/${vehicleId}/sensors/health`)
  return res.data ?? {}
}

export const getVehiclePlayback = async (
  vehicleId: string | number,
  params: { start_date: string; end_date: string }
): Promise<VehiclePlaybackResult> => {
  const { data } = await api.get(`/admin/vehicles/${vehicleId}/playback`, { params })
  return { data: data.data ?? [], meta: data.meta }
}

export interface VehicleMetrics {
  total: number
  with_device: number
  without_device: number
  active: number
  inactive: number
  maintenance: number
}

type MetricValue = number | { count?: number; periodic?: number } | null | undefined

function extractCount(v: MetricValue): number {
  if (v == null) return 0
  if (typeof v === 'number') return v
  return v.count ?? 0
}

export const getVehicleMetrics = async (): Promise<VehicleMetrics> => {
  const { data: res } = await api.get('/admin/vehicles/stats')
  const d = res.data ?? res
  return {
    total:          extractCount(d.total),
    with_device:    extractCount(d.with_device),
    without_device: extractCount(d.without_device),
    active:         extractCount(d.active),
    inactive:       extractCount(d.inactive),
    maintenance:    extractCount(d.maintenance ?? d.under_maintenance),
  }
}

// ─── Import / Export ──────────────────────────────────────────────────────────

function downloadBlob(data: BlobPart, filename: string, type: string) {
  const blob = new Blob([data], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export const downloadVehicleImportTemplate = async (): Promise<void> => {
  const response = await api.get('/admin/vehicles/export/template', { responseType: 'blob' })
  downloadBlob(
    response.data,
    'vehicles_import_template.xlsx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  )
}

export const exportVehicles = async (filters?: VehicleFilters): Promise<void> => {
  const response = await api.get('/admin/vehicles/export', {
    params: { ...filters, format: 'csv' },
    responseType: 'blob',
  })
  downloadBlob(response.data, `vehicles-${Date.now()}.csv`, 'text/csv')
}

export const bulkDeleteVehicles = async (ids: Array<string | number>): Promise<void> => {
  await api.delete('/admin/vehicles/bulk', { data: { ids } })
}

export const importVehicles = async (
  file: File,
  organizationId: string | number
): Promise<ImportStartedResponse> => {
  const form = new FormData()
  form.append('file', file)
  form.append('model', 'Vehicle')
  form.append('organization_id', String(organizationId))
  const { data } = await api.post('/admin/file/import', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data.data
}
