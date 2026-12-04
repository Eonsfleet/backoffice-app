'use client'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import type { Bounds } from '@/features/connectivity/api'

export const FIELD_COPY: Record<string, { label: string; unit: 'minutes' | 'days'; help: string }> = {
  delayed_after_minutes: { label: 'Delayed after', unit: 'minutes', help: 'Quiet for longer than this and the tracker shows as Delayed. It still counts as online.' },
  signal_lost_after_minutes: { label: 'Signal lost after', unit: 'minutes', help: 'Quiet for longer than this and the tracker shows as Signal lost, usually no coverage, no SIM data or power.' },
  offline_after_minutes: { label: 'Offline after', unit: 'minutes', help: 'Quiet for longer than this and the tracker is called Offline and needs follow-up.' },
  dormant_after_days: { label: 'Dormant after', unit: 'days', help: 'Silent for this many days and the tracker is greyed out as Dormant and left out of uptime.' },
}

export function toInt(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null
  return Number(value)
}

export function ThresholdField({
  name, value, onChange, disabled, bounds, defaultValue, defaultLabel = 'default', onReset, resetLabel = 'Reset to default', placeholder, error,
}: {
  name: string
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  bounds?: Bounds
  defaultValue?: number | null
  defaultLabel?: string
  onReset?: () => void
  resetLabel?: string
  placeholder?: string
  error?: string
}) {
  const copy = FIELD_COPY[name]
  const id = `connectivity-${name}`
  const unit = copy.unit === 'days' ? 'days' : 'min'
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{copy.label} <span className="font-normal text-muted-foreground">({copy.unit})</span></Label>
      <div className="flex items-center gap-2">
        <Input id={id} type="number" inputMode="numeric" min={bounds?.min} max={bounds?.max} step={1} className="max-w-[10rem]"
          value={value} disabled={disabled} placeholder={placeholder} onChange={(e) => onChange(e.target.value)}
          aria-describedby={`${id}-help`} aria-invalid={!!error} />
        {onReset && <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onReset}>{resetLabel}</Button>}
      </div>
      <p id={`${id}-help`} className="text-xs text-muted-foreground">
        {copy.help}
        {defaultValue != null && <> The {defaultLabel} is {defaultValue} {unit}.</>}
        {bounds && <> Allowed: {bounds.min} to {bounds.max} {unit}.</>}
      </p>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </div>
  )
}
