'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { QueryError } from '@/components/shared/QueryError'
import { useAuthStore } from '@/stores/auth.store'
import { apiErrorMessage, previewSentence } from '@/lib/connectivity'
import { getConnectivitySettings, updateConnectivitySettings, type PlatformThresholds } from '@/features/connectivity/api'
import { ThresholdField, toInt } from '@/features/connectivity/components/ThresholdFields'

const KEYS: (keyof PlatformThresholds)[] = ['delayed_after_minutes', 'signal_lost_after_minutes', 'offline_after_minutes', 'dormant_after_days']

export function PlatformConnectivitySettings() {
  const qc = useQueryClient()
  const canEdit = useAuthStore(s => s.user?.role === 'super_admin')
  const { data, isLoading, error, refetch } = useQuery({ queryKey: ['connectivity-settings'], queryFn: getConnectivitySettings, staleTime: 60_000 })
  const [draft, setDraft] = useState<Record<string, string> | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const base: Record<string, string> = data ? Object.fromEntries(KEYS.map(k => [k, String(data.thresholds[k])])) : {}
  const values = draft ?? base
  const setValues = (fn: (prev: Record<string, string>) => Record<string, string>) => setDraft(fn(values))

  const save = useMutation({
    mutationFn: () => updateConnectivitySettings(Object.fromEntries(KEYS.map(k => [k, toInt(values[k] ?? '')])) as unknown as PlatformThresholds),
    onSuccess: () => {
      setServerError(null)
      setDraft(null)
      toast.success('Connectivity windows saved')
      void qc.invalidateQueries({ queryKey: ['connectivity-settings'] })
    },
    onError: (err) => {
      const msg = apiErrorMessage(err, 'Could not save the connectivity windows')
      setServerError(msg)
      toast.error(msg)
    },
  })

  if (error) return <QueryError error={error} retry={() => void refetch()} />
  if (isLoading || !data) return <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>

  const parsed = KEYS.map(k => toInt(values[k] ?? ''))
  const allValid = parsed.every(v => v !== null)
  const dirty = KEYS.some(k => values[k] !== String(data.thresholds[k]))
  const outOfBounds = (k: keyof PlatformThresholds) => {
    const n = toInt(values[k] ?? '')
    const b = data.bounds?.[k]
    if (n === null) return 'Enter a whole number.'
    if (b && (n < b.min || n > b.max)) return `Must be between ${b.min} and ${b.max}.`
    return undefined
  }
  const [d, s, o, dorm] = parsed

  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
      <p className="text-sm text-muted-foreground">
        These windows decide how long a tracker can stay quiet before it is shown as Delayed, Signal lost, Offline or Dormant. Longer windows delay when a vehicle is called offline, but they never hide the last-seen time. Organisations can override the three minute windows.
      </p>
      {!canEdit && <p className="rounded-md border border-border bg-muted/40 p-3 text-sm">Only super admins can change these windows. You can view the current values.</p>}
      <div className="grid gap-5 md:grid-cols-2">
        {KEYS.map(k => (
          <ThresholdField key={k} name={k} value={values[k] ?? ''} disabled={!canEdit || save.isPending}
            onChange={(v) => { setValues(prev => ({ ...prev, [k]: v })); setServerError(null) }}
            bounds={data.bounds?.[k]} defaultValue={data.defaults?.[k]}
            onReset={() => setValues(prev => ({ ...prev, [k]: String(data.defaults[k]) }))}
            error={dirty ? outOfBounds(k) : undefined} />
        ))}
      </div>
      {allValid && <p className="rounded-md bg-muted/40 p-3 text-sm" aria-live="polite">{previewSentence({ delayed_after_minutes: d!, signal_lost_after_minutes: s!, offline_after_minutes: o! }, dorm)}.</p>}
      {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={!canEdit || !dirty || !allValid || save.isPending}>{save.isPending ? 'Saving…' : 'Save windows'}</Button>
        {dirty && <Button type="button" variant="outline" disabled={save.isPending} onClick={() => setDraft(null)}>Discard changes</Button>}
      </div>
    </form>
  )
}
