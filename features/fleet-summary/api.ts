import { api } from '@/lib/api/client'
import type { ConnectivityCounts } from '@/lib/connectivity'

export const FLEET_SORTS = {
  offline_percentage: 'Offline %',
  offline: 'Offline count',
  online: 'Online count',
  total_assets: 'Total assets',
  name: 'Name',
} as const

export type FleetSort = keyof typeof FLEET_SORTS

export interface FleetCounts {
  total_assets: number
  without_tracker: number
  online: number
  offline: number
  /** Null when no vehicle has a tracker: there is nothing to take a share of. */
  offline_percentage: number | null
}

export interface FleetRow extends FleetCounts {
  organization: { identifier: number; name: string; status: string | null; is_sandbox: boolean }
  connectivity: ConnectivityCounts
}

export interface FleetSummaryData {
  source: 'live' | 'snapshot'
  date: string
  /** Null for a past day with no saved snapshot. */
  captured_at: string | null
  totals: FleetCounts & { organizations: number }
  organizations: FleetRow[]
  meta: { page: number; per_page: number; total: number; last_page: number }
}

export interface FleetFilters {
  search?: string
  status?: string
  date?: string
  include_sandbox?: 1
  sort?: FleetSort
  direction?: 'asc' | 'desc'
}

const URL_PATH = '/admins/analytics/fleet-summary'

export const getFleetSummary = async (params: FleetFilters & { page?: number; per_page?: number }): Promise<FleetSummaryData> => {
  const { data } = await api.get(URL_PATH, { params })
  return data.data as FleetSummaryData
}

export const exportFleetSummary = async (params: FleetFilters): Promise<void> => {
  const response = await api.get(`${URL_PATH}/export`, { params, responseType: 'blob' })
  const url = URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `fleet-summary-${params.date ?? 'live'}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
