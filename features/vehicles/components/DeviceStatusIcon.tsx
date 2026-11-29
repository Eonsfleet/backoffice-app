import { CircleDashed, Wifi, WifiOff } from 'lucide-react'
import type { Connectivity } from '@/types/api'
import { resolveConnectivityState } from '@/lib/connectivity'

export function DeviceStatusIcon({ status, connectivity, isOnline }: { status?: string | null; connectivity?: Connectivity | null; isOnline?: boolean | null }) {
  const state = resolveConnectivityState(connectivity, { is_online: isOnline, status })
  if (!state && !status) return <CircleDashed className="h-3.5 w-3.5 text-muted-foreground/40" />
  if (state === 'online' || state === 'delayed') return <Wifi className="h-3.5 w-3.5 text-emerald-500" />
  if (state === 'signal_lost') return <WifiOff className="h-3.5 w-3.5 text-amber-500" />
  if (state === 'offline') return <WifiOff className="h-3.5 w-3.5 text-red-500" />
  if (state === 'dormant') return <WifiOff className="h-3.5 w-3.5 text-muted-foreground" />
  return <CircleDashed className="h-3.5 w-3.5 text-blue-500" />
}
