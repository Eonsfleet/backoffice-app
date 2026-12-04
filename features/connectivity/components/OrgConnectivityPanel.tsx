'use client'

import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { QueryError } from '@/components/shared/QueryError'
import { useAuthStore } from '@/stores/auth.store'
import { apiErrorMessage, previewSentence } from '@/lib/connectivity'
import { getOrgConnectivitySettings, updateOrgConnectivitySettings, MINUTE_FIELDS, type MinuteField } from '@/features/connectivity/api'
import { FIELD_COPY, ThresholdField, toInt } from '@/features/connectivity/components/ThresholdFields'

export function OrgConnectivityPanel({ identifier }: { identifier: string | number }) {
  const qc = useQueryClient()
  const superAdmin = useAuthStore(s => s.user?.role === 'super_admin')
  const queryKey = ['org-connectivity-settings', String(identifier)]
  const { data, isLoading, error, refetch } = useQuery({ queryKey, queryFn: () => getOrgConnectivitySettings(identifier), staleTime: 30_000 })
  const [draft, setDraft] = useState<Record<string, string> | null>(null)
  const [serverError, setServerError] = useState<string | null>(null)

  const base: Record<string, string> = data ? Object.fromEntries(MINUTE_FIELDS.map(k => [k, data.overrides[k] == null ? '' : String(data.overrides[k])])) : {}
  const values = draft ?? base
  const setValues = (fn: (prev: Record<string, string>) => Record<string, string>) => setDraft(fn(values))

  const save = useMutation({
    mutationFn: () => updateOrgConnectivitySettings(identifier, Object.fromEntries(MINUTE_FIELDS.map(k => [k, (values[k] ?? '').trim() === '' ? null : toInt(values[k]!)])) as Record<MinuteField, number | null>),
    onSuccess: () => {
      setServerError(null)
      setDraft(null)
      toast.success('Organisation connectivity windows saved')
      void qc.invalidateQueries({ queryKey })
    },
    onError: (err) => {
      const msg = apiErrorMessage(err, 'Could not save the organisation windows')
      setServerError(msg)
      toast.error(msg)
    },
  })

  if (error) return <QueryError error={error} retry={() => void refetch()} />
  if (isLoading || !data) return <Skeleton className="h-64 w-full" />

  const dirty = MINUTE_FIELDS.some(k => values[k] !== (data.overrides[k] == null ? '' : String(data.overrides[k])))
  const invalid = MINUTE_FIELDS.some(k => (values[k] ?? '').trim() !== '' && toInt(values[k]!) === null)
  // Preview of what the form would produce: typed override, else the platform value.
  const pick = (k: MinuteField) => (values[k] ?? '').trim() !== '' ? (toInt(values[k]!) ?? data.effective[k]) : data.platform[k]
  const preview = previewSentence({ delayed_after_minutes: pick('delayed_after_minutes'), signal_lost_after_minutes: pick('signal_lost_after_minutes'), offline_after_minutes: pick('offline_after_minutes') }, data.platform.dormant_after_days)

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Connectivity windows</CardTitle>
        <CardDescription>How long this organisation&apos;s trackers can stay quiet before their state changes. Longer windows delay when a vehicle is called offline but never hide last-seen time. Leave a field empty to use the platform value.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MINUTE_FIELDS.map(k => (
            <div key={k} className="rounded-md border p-3">
              <dt className="text-xs text-muted-foreground">{FIELD_COPY[k].label}</dt>
              <dd className="mt-1 text-sm font-medium tabular-nums">{data.effective[k]} min</dd>
              <dd className="text-xs text-muted-foreground">{data.overrides[k] == null ? `Platform value (${data.platform[k]} min)` : `Overridden (platform ${data.platform[k]} min)`}</dd>
            </div>
          ))}
          <div className="rounded-md border p-3">
            <dt className="text-xs text-muted-foreground">{FIELD_COPY.dormant_after_days.label}</dt>
            <dd className="mt-1 text-sm font-medium tabular-nums">{data.effective.dormant_after_days} days</dd>
            <dd className="text-xs text-muted-foreground">Platform only, read-only here</dd>
          </div>
        </dl>
        <p className="rounded-md bg-muted/40 p-3 text-sm" aria-live="polite">{preview}.</p>
        {superAdmin ? (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate() }}>
            <div className="grid gap-5 md:grid-cols-3">
              {MINUTE_FIELDS.map(k => (
                <ThresholdField key={k} name={k} value={values[k] ?? ''} disabled={save.isPending}
                  onChange={(v) => { setValues(prev => ({ ...prev, [k]: v })); setServerError(null) }}
                  bounds={data.bounds?.[k]} defaultValue={data.platform[k]} defaultLabel="platform value"
                  placeholder={`Platform (${data.platform[k]})`} onReset={() => setValues(prev => ({ ...prev, [k]: '' }))} resetLabel="Use platform value" />
              ))}
            </div>
            {serverError && <p role="alert" className="text-sm text-destructive">{serverError}</p>}
            <Button type="submit" disabled={!dirty || invalid || save.isPending}>{save.isPending ? 'Saving…' : 'Save organisation windows'}</Button>
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">Only super admins can change these windows.</p>
        )}
      </CardContent>
    </Card>
  )
}
