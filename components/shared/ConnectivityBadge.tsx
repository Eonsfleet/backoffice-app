import { StatusBadge } from '@/components/shared/StatusBadge'
import { CONNECTIVITY_META, resolveConnectivityState } from '@/lib/connectivity'
import { Timestamp } from '@/components/shared/Timestamp'
import { cn } from '@/lib/utils'
import type { Connectivity } from '@/types/api'

type Props = {
  connectivity?: Connectivity | null
  /** Legacy fields used when `connectivity` is missing from an old response. */
  fallback?: { is_online?: boolean | null; status?: string | null }
  /** Show "silent for ..." next to the badge. */
  showDuration?: boolean
  className?: string
}

export function ConnectivityBadge({ connectivity, fallback, showDuration, className }: Props) {
  const state = resolveConnectivityState(connectivity, fallback)
  if (!state) return <span className="text-xs text-muted-foreground">Unknown</span>
  const meta = CONNECTIVITY_META[state]
  const silent = connectivity?.silent_for
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1.5', className)} title={meta.hint}>
      <StatusBadge status={state} variant={meta.tone} label={connectivity?.label || meta.label} />
      {state === 'delayed' && <span className="text-xs text-muted-foreground">quieter than usual</span>}
      {showDuration && silent && state !== 'online' && state !== 'not_connected' && <span className="text-xs text-muted-foreground">silent {silent}</span>}
    </span>
  )
}

export function connectivityLastSeen(connectivity?: Connectivity | null, fallbackIso?: string | null): string | null {
  return connectivity?.last_seen_at ?? fallbackIso ?? null
}

export function ConnectivityLastSeen({ connectivity, fallbackIso }: { connectivity?: Connectivity | null; fallbackIso?: string | null }) {
  const iso = connectivityLastSeen(connectivity, fallbackIso)
  if (!iso) return <span className="text-xs text-muted-foreground">Never reported</span>
  return (
    <span className="inline-flex flex-col">
      <Timestamp value={iso} />
      {connectivity?.silent_for && <span className="text-xs text-muted-foreground">silent {connectivity.silent_for}</span>}
    </span>
  )
}
