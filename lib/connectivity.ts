import type { Connectivity, ConnectivityStateKey } from '@/types/api'

export type ConnectivityTone = 'success' | 'warning' | 'error' | 'neutral'

export interface ConnectivityMeta {
  label: string
  tone: ConnectivityTone
  hint: string
  /** States support staff should look at. Dormant and not-connected are not incidents. */
  needsAttention: boolean
}

export const CONNECTIVITY_META: Record<ConnectivityStateKey, ConnectivityMeta> = {
  online: { label: 'Online', tone: 'success', hint: 'Reporting normally.', needsAttention: false },
  delayed: { label: 'Delayed', tone: 'success', hint: 'Quieter than usual but still counted as online.', needsAttention: false },
  signal_lost: { label: 'Signal lost', tone: 'warning', hint: 'Likely no coverage, no SIM data or a power interruption. Still counted as online; it goes offline only after the offline window.', needsAttention: true },
  offline: { label: 'Offline', tone: 'error', hint: 'Silent beyond the offline window. Needs follow-up.', needsAttention: true },
  dormant: { label: 'Dormant', tone: 'neutral', hint: 'Silent for weeks. Excluded from uptime figures.', needsAttention: true },
  not_connected: { label: 'Not yet connected', tone: 'neutral', hint: 'Has never reported, for example a fresh install. Not an incident.', needsAttention: false },
}

export const CONNECTIVITY_STATES = Object.keys(CONNECTIVITY_META) as ConnectivityStateKey[]

export function isConnectivityState(value: unknown): value is ConnectivityStateKey {
  return typeof value === 'string' && value in CONNECTIVITY_META
}

/** Tolerates old responses: anything without a known state becomes null. */
export function normalizeConnectivity(raw: unknown): Connectivity | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<Connectivity>
  if (!isConnectivityState(r.state)) return null
  return {
    state: r.state,
    label: typeof r.label === 'string' && r.label ? r.label : CONNECTIVITY_META[r.state].label,
    is_online: typeof r.is_online === 'boolean' ? r.is_online : r.state === 'online' || r.state === 'delayed' || r.state === 'signal_lost',
    last_seen_at: r.last_seen_at ?? null,
    silent_minutes: typeof r.silent_minutes === 'number' ? r.silent_minutes : null,
    silent_for: r.silent_for ?? null,
  }
}

/**
 * The state to display. Falls back to the legacy is_online / status flags when the API
 * did not send `connectivity`; returns null when nothing is known (never invented).
 */
export function resolveConnectivityState(
  connectivity: Connectivity | null | undefined,
  fallback?: { is_online?: boolean | null; status?: string | null },
): ConnectivityStateKey | null {
  if (connectivity?.state) return connectivity.state
  if (fallback?.is_online === true) return 'online'
  if (fallback?.is_online === false) return 'offline'
  if (fallback?.status === 'online') return 'online'
  if (fallback?.status === 'offline') return 'offline'
  return null
}

export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  if (minutes < 1440) {
    const h = minutes / 60
    return Number.isInteger(h) ? `${h} h` : `${minutes} min`
  }
  const d = minutes / 1440
  return Number.isInteger(d) ? `${d} ${d === 1 ? 'day' : 'days'}` : `${Math.round(minutes / 60)} h`
}

export interface ConnectivityMinutes {
  delayed_after_minutes: number
  signal_lost_after_minutes: number
  offline_after_minutes: number
}

export function previewSentence(t: ConnectivityMinutes, dormantAfterDays?: number | null): string {
  const base = `Online up to ${formatMinutes(t.delayed_after_minutes)}, Delayed to ${formatMinutes(t.signal_lost_after_minutes)}, Signal lost to ${formatMinutes(t.offline_after_minutes)} (still online), then Offline`
  return dormantAfterDays != null ? `${base}; Dormant after ${dormantAfterDays} ${dormantAfterDays === 1 ? 'day' : 'days'}` : base
}

export function apiErrorMessage(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })?.response?.data
  const first = data?.errors ? Object.values(data.errors).flat()[0] : undefined
  return first ?? data?.message ?? fallback
}

export type ConnectivityCounts = Record<ConnectivityStateKey, number>

/** Returns null when the API did not send per-state counts, so callers fall back to the old numbers. */
export function normalizeConnectivityCounts(raw: unknown): ConnectivityCounts | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const out = {} as ConnectivityCounts
  let any = false
  for (const key of CONNECTIVITY_STATES) {
    const n = Number(r[key])
    if (r[key] != null && Number.isFinite(n)) any = true
    out[key] = Number.isFinite(n) ? n : 0
  }
  return any ? out : null
}
