'use client'

import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { CalendarPlus, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

import { SlideOver } from '@/components/shared/SlideOver'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { extendFreeTrial } from '@/features/subscriptions/api'
import { useAuthStore } from '@/stores/auth.store'
import type { Organization } from '@/types/api'

// The server enforces all of these; they are repeated to explain the form.
const MAX_DAYS = 14
const MIN_REASON = 10

/** PRD 5.5: super admin and support may extend a running free trial once. */
export function ExtendTrial({ org }: { org: Organization }) {
  const role = useAuthStore((s) => s.user?.role)
  const [open, setOpen] = useState(false)
  const trial = org.current_plan?.free_trial

  if (!trial?.active || (role !== 'super_admin' && role !== 'support')) return null

  return (
    <>
      <Button
        variant="outline"
        className="w-full justify-start"
        size="sm"
        disabled={trial.extended}
        onClick={() => setOpen(true)}
      >
        <CalendarPlus className="mr-2 h-3.5 w-3.5" />
        {trial.extended ? 'Trial already extended' : 'Extend trial'}
      </Button>
      <SlideOver
        open={open}
        onOpenChange={setOpen}
        title="Extend trial"
        description={`${org.name} · a trial can be extended only once`}
      >
        {open && (
          <ExtendTrialForm
            organizationId={org.identifier ?? org.id}
            endsAt={trial.ends_at}
            onDone={() => setOpen(false)}
          />
        )}
      </SlideOver>
    </>
  )
}

function ExtendTrialForm({
  organizationId,
  endsAt,
  onDone,
}: {
  organizationId: string | number
  endsAt: string | null
  onDone: () => void
}) {
  const qc = useQueryClient()
  const [days, setDays] = useState('7')
  const [reason, setReason] = useState('')
  const count = Number(days)
  const valid = Number.isInteger(count) && count >= 1 && count <= MAX_DAYS && reason.trim().length >= MIN_REASON

  const mutation = useMutation({
    mutationFn: () => extendFreeTrial(organizationId, { days: count, reason: reason.trim() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['organization'] })
      qc.invalidateQueries({ queryKey: ['organizations'] })
      toast.success('Trial extended')
      onDone()
    },
    onError: (err) => {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      toast.error(msg ?? 'Could not extend the trial')
    },
  })

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (valid) mutation.mutate()
      }}
    >
      {endsAt && (
        <p className="text-sm text-muted-foreground">
          Currently ends {format(new Date(endsAt), 'MMM d, yyyy, h:mm a')}.
        </p>
      )}
      <div className="space-y-2">
        <Label htmlFor="extend-days">Extra days (1 to {MAX_DAYS})</Label>
        <Input
          id="extend-days"
          type="number"
          min={1}
          max={MAX_DAYS}
          value={days}
          onChange={(event) => setDays(event.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="extend-reason">Reason</Label>
        <Textarea id="extend-reason" value={reason} onChange={(event) => setReason(event.target.value)} />
        <p className="text-xs text-muted-foreground">
          At least {MIN_REASON} characters. It is kept in the audit log.
        </p>
      </div>
      <Button type="submit" disabled={!valid || mutation.isPending}>
        {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {mutation.isPending ? 'Extending…' : 'Extend trial'}
      </Button>
    </form>
  )
}
