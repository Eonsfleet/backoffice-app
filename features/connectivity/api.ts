import { api } from '@/lib/api/client'

export type Bounds = { min: number; max: number }

export interface PlatformThresholds {
  delayed_after_minutes: number
  signal_lost_after_minutes: number
  offline_after_minutes: number
  dormant_after_days: number
}

export interface ConnectivitySettings {
  thresholds: PlatformThresholds
  defaults: PlatformThresholds
  bounds: Record<keyof PlatformThresholds, Bounds>
}

export type MinuteField = 'delayed_after_minutes' | 'signal_lost_after_minutes' | 'offline_after_minutes'
export const MINUTE_FIELDS: MinuteField[] = ['delayed_after_minutes', 'signal_lost_after_minutes', 'offline_after_minutes']

export interface OrgConnectivitySettings {
  effective: PlatformThresholds
  overrides: Record<MinuteField, number | null>
  platform: PlatformThresholds
  bounds: Record<MinuteField, Bounds>
}

export const getConnectivitySettings = async (): Promise<ConnectivitySettings> => {
  const { data } = await api.get('/admin/settings/connectivity')
  return data.data as ConnectivitySettings
}

export const updateConnectivitySettings = async (payload: Partial<PlatformThresholds>): Promise<void> => {
  await api.patch('/admin/settings/connectivity', payload)
}

export const getOrgConnectivitySettings = async (organization: string | number): Promise<OrgConnectivitySettings> => {
  const { data } = await api.get(`/admin/organizations/${organization}/connectivity-settings`)
  return data.data as OrgConnectivitySettings
}

export const updateOrgConnectivitySettings = async (
  organization: string | number,
  payload: Partial<Record<MinuteField, number | null>>,
): Promise<void> => {
  await api.put(`/admin/organizations/${organization}/connectivity-settings`, payload)
}
