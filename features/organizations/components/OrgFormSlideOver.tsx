'use client'

import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { organizationCreateSchema, organizationEditSchema, organizationCreatePayload, type OrganizationFormValues } from '@/features/organizations/form-schema'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { StepIndicator } from '@/components/shared/StepIndicator'
import { UserCreateForm } from '@/features/users/components/UserCreateForm'
import { SlideOver } from '@/components/shared/SlideOver'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createOrganization, updateOrganization } from '@/features/organizations/api'
import { listPlans } from '@/features/subscriptions/api'
import type { Organization } from '@/types/api'
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select'

type FormValues = OrganizationFormValues & { slug?: string }

type ApiErrorBody = {
  message?: string
  errors?: Array<{ detail?: string; source?: { pointer?: string } }>
}

interface OrgFormSlideOverProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  org?: Organization | null
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">{label}</Label>
      {children}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

// The administrator is created after the organization exists, so step 2 can
// only be skipped, not undone — going back would create a second organization.
const ONBOARDING_STEPS = ['Organization', 'Administrator'] as const

export function OrgFormSlideOver({ open, onOpenChange, org }: OrgFormSlideOverProps) {
  const qc = useQueryClient()
  const isEdit = !!org
  const [createdOrg, setCreatedOrg] = useState<Organization | null>(null)
  const step: 1 | 2 = createdOrg ? 2 : 1

  const handleOpenChange = (next: boolean) => {
    if (!next) setCreatedOrg(null)
    onOpenChange(next)
  }

  const { register, handleSubmit, reset, setValue, setError, control, formState: { errors } } = useForm<FormValues>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(isEdit ? organizationEditSchema : organizationCreateSchema) as any,
    defaultValues: { billing_type: 'poc', evaluation_days: 30, billing_cycle: 'monthly' },
  })
  const billingType = useWatch({ control, name: 'billing_type' }) ?? 'poc'
  const planId = useWatch({ control, name: 'plan_id' }) ?? ''
  const billingCycle = useWatch({ control, name: 'billing_cycle' }) ?? 'monthly'

  // Only the create form needs the catalogue — an edit never touches the plan.
  const { data: plans = [], isFetching: plansFetching } = useQuery({
    queryKey: ['plans', 'organization-form'],
    queryFn: listPlans,
    enabled: open && !isEdit,
    staleTime: 60_000,
  })

  useEffect(() => {
    if (org) {
      // Prefill each address part from the flattened resource. Blanking these
      // out (as this form used to) submitted empty strings that overwrote the
      // organization's stored street/city/state/country on every save.
      reset({
        name:         org.name ?? '',
        email:        org.email ?? '',
        phone_number: org.phone ?? '',
        fleet_size:   org.fleet_size ?? undefined,
        industry:     org.industry ?? '',
        street:       org.street ?? '',
        city:         org.city ?? '',
        state:        org.state ?? '',
        country:      org.country ?? '',
        slug:         org.slug ?? '',
        plan_id:     String(org.current_plan?.plan?.id ?? ''),
        billing_cycle: (org.current_plan?.billing_cycle as 'monthly' | 'quarterly' | 'yearly') ?? 'monthly',
        billing_type: 'poc', evaluation_days: 30,
      })
    } else {
      reset({
        name: '', email: '', phone_number: '', industry: '',
        street: '', city: '', state: '', country: '',
        plan_id: '', billing_type: 'poc', billing_cycle: 'monthly', evaluation_days: 30,
      })
    }
  }, [org, reset, open])

  const mutation = useMutation({
    mutationFn: (values: FormValues) => {
      if (isEdit) {
        const { slug, ...details } = organizationEditSchema.parse(values)
        // Send the slug only when it changed, so saving other details never
        // trips the slug's uniqueness or reserved-word checks.
        return updateOrganization(org!.id, slug && slug !== org!.slug ? { ...details, slug } : details)
      }
      return createOrganization(organizationCreatePayload(values))
    },
    onSuccess: (saved) => {
      qc.invalidateQueries({ queryKey: ['organizations'] })
      if (isEdit) {
        qc.invalidateQueries({ queryKey: ['organization', String(org!.id)] })
        toast.success('Organization updated')
        onOpenChange(false)
        return
      }
      toast.success('Organization created')
      setCreatedOrg(saved)
    },
    onError: (err) => {
      // Surface the API's own validation message (e.g. "The email has already
      // been taken.") instead of a generic failure the admin can't act on.
      const data = (err as { response?: { data?: ApiErrorBody } })?.response?.data
      const slugError = data?.errors?.find((e) => e.source?.pointer === '/data/attributes/slug')
      if (slugError?.detail) setError('slug', { message: slugError.detail })
      toast.error(data?.message ?? (isEdit ? 'Failed to update organization' : 'Failed to create organization'))
    },
  })

  return (
    <SlideOver
      open={open}
      onOpenChange={handleOpenChange}
      title={isEdit ? 'Edit Organization' : 'New Organization'}
      description={isEdit
        ? 'Update organization details.'
        : step === 1
          ? 'Step 1 of 2: add the organization to the platform.'
          : `Step 2 of 2: create the administrator for ${createdOrg!.name}.`}
      width="md"
    >
      {!isEdit && <div className="px-5 pb-5"><StepIndicator steps={ONBOARDING_STEPS} current={step} /></div>}

      {step === 2 && createdOrg ? (
        <UserCreateForm
          organization={{ id: createdOrg.id, name: createdOrg.name }}
          role={{ name: 'administrator', label: 'Administrator' }}
          cancelLabel="Skip for now"
          onSuccess={() => handleOpenChange(false)}
          onCancel={() => handleOpenChange(false)}
        />
      ) : (
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-5 px-5">

        {/* Name */}
        {!isEdit && <p className="text-sm text-muted-foreground">New organizations are created with an active account status.</p>}
        <Field label="Organization Name *" error={errors.name?.message}>
          <Input {...register('name')} placeholder="Sahara Transport" />
        </Field>

        {isEdit ? (
          <Field label="Slug" error={errors.slug?.message}>
            <Input {...register('slug')} placeholder="sahara-transport" className="font-mono" autoComplete="off" />
            <p className="text-xs text-muted-foreground">Also the organization&apos;s subdomain. Changing it changes their sign-in address.</p>
          </Field>
        ) : (
          <p className="text-xs text-muted-foreground">The slug and subdomain are generated from the name.</p>
        )}

        {/* Email + Phone */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Business Email" error={errors.email?.message}>
            <Input {...register('email')} placeholder="admin@sahara.com" type="email" />
          </Field>
          <Field label="Phone Number" error={errors.phone_number?.message}>
            <Input {...register('phone_number')} placeholder="+2348120734527" />
          </Field>
        </div>

        {/* Fleet size + Industry */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Fleet Size" error={errors.fleet_size?.message}>
            <Input {...register('fleet_size')} placeholder="50" type="number" min={1} />
          </Field>
          <Field label="Industry" error={errors.industry?.message}>
            <Input {...register('industry')} placeholder="Logistics" />
          </Field>
        </div>

        {/* Address */}
        <Field label="Street Address" error={errors.street?.message}>
          <Input {...register('street')} placeholder="14 Alimosho Street" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="City" error={errors.city?.message}>
            <Input {...register('city')} placeholder="Lagos" />
          </Field>
          <Field label="State" error={errors.state?.message}>
            <Input {...register('state')} placeholder="Lagos" />
          </Field>
        </div>

        <Field label="Country" error={errors.country?.message}>
          <Input {...register('country')} placeholder="Nigeria" />
        </Field>

        {!isEdit && (
          <div className="space-y-4 rounded-md border border-border p-4">
            <p className="text-xs text-muted-foreground">
              Choose a POC evaluation or a production subscription for the selected plan.
            </p>
            {billingType === 'production' && <p className="text-xs text-muted-foreground">
              The production plan is assigned now. Purchase asset capacity from the subscriber account before onboarding vehicles.
            </p>}

            <Field label="Plan Type *" error={errors.billing_type?.message}>
              <Select value={billingType} onValueChange={(value) => setValue('billing_type', value as FormValues['billing_type'], { shouldValidate: true })}>
                <SelectTrigger aria-label="Plan type"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="poc">POC (proof of concept)</SelectItem>
                  <SelectItem value="production">Production</SelectItem>
                </SelectContent>
              </Select>
            </Field>

            <Field label="Plan *" error={errors.plan_id?.message}>
              <Select
                value={planId}
                onValueChange={(value) => setValue('plan_id', value, { shouldValidate: true })}
                disabled={plansFetching}
              >
                <SelectTrigger aria-label="Plan">
                  <SelectValue placeholder={plansFetching ? 'Loading plans…' : 'Select plan'} />
                </SelectTrigger>
                <SelectContent>
                  {plans.map((plan) => (
                    <SelectItem key={plan.id} value={String(plan.id)}>{plan.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <div className="grid gap-4 sm:grid-cols-2">
              {billingType === 'production' && <Field label="Billing Cycle *" error={errors.billing_cycle?.message}>
                <Select
                  value={billingCycle}
                  onValueChange={(value) => setValue('billing_cycle', value as FormValues['billing_cycle'], { shouldValidate: true })}
                >
                  <SelectTrigger aria-label="Billing cycle">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
              </Field>}

              {billingType === 'poc' && <Field label="POC Period (days) *" error={errors.evaluation_days?.message}>
                <Input {...register('evaluation_days')} aria-label="POC period in days" type="number" min={15} max={30} step={1} placeholder="30" />
                <p className="text-xs text-muted-foreground">15–30 days. POC evaluations are measured in days.</p>
              </Field>}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEdit ? 'Save Changes' : 'Create & Continue'}
          </Button>
        </div>
      </form>
      )}
    </SlideOver>
  )
}
