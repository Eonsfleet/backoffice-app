'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Save, Send } from 'lucide-react'
import Link from 'next/link'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermission } from '@/hooks/usePermission'
import { listOrganizations } from '@/features/organizations/api'
import { createAnnouncement, publishAnnouncement, updateAnnouncement } from '../api'
import { allowedActions, PLACEMENT_LABEL, STATUS_LABEL, TYPE_LABEL, validateAnnouncement, VISIBILITY_LABEL } from '../lib'
import { ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES, PLACEMENTS, type Announcement, type AnnouncementInput, type Placement } from '../types'
import { AnnouncementPreview } from './AnnouncementPreview'
import { CtaPicker } from './CtaPicker'
import { RichTextEditor } from './RichTextEditor'

type Draft = Partial<AnnouncementInput>
const ROLES = [['fleet_manager', 'Fleet managers'], ['driver', 'Drivers']] as const
const EMPTY: Draft = { type: 'product_announcement', visibility: 'public', title: '', summary: '', body: '', cta: null, placements: [], audience: null, requires_acknowledgement: false, publish_at: null, expires_at: null }

export const toDraft = (a: Announcement): Draft => ({
  type: a.type, visibility: a.visibility, title: a.title, summary: a.summary ?? '', body: a.body ?? '', cta: a.cta, placements: a.placements,
  audience: a.audience, requires_acknowledgement: a.requires_acknowledgement, publish_at: a.publish_at, expires_at: a.expires_at,
})
const toLocal = (iso: string | null | undefined) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const fromLocal = (v: string) => v ? new Date(v).toISOString() : null

function Section({ n, title, hint, children, error }: { n: number; title: string; hint?: string; children: React.ReactNode; error?: string }) {
  return <section aria-labelledby={`s${n}`} className="rounded-xl border bg-card p-5">
    <h2 id={`s${n}`} className="flex items-center gap-2 text-base font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">{n}</span>{title}</h2>
    {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    <div className="mt-4 space-y-4">{children}</div>
    {error && <p role="alert" className="mt-3 text-xs text-status-error">{error}</p>}
  </section>
}
const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => <div><label htmlFor={id} className="mb-1.5 block text-xs font-medium">{label}</label>{children}</div>
const selectCls = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

export default function AnnouncementForm({ initial }: { initial?: Announcement }) {
  const router = useRouter()
  const canManage = usePermission('admin.announcements.manage')
  const canPublish = usePermission('admin.announcements.publish')
  const [id, setId] = useState(initial?.id)
  const [draft, setDraft] = useState<Draft>(initial ? toDraft(initial) : EMPTY)
  const [tried, setTried] = useState(false)
  const [orgQ, setOrgQ] = useState('')
  const dOrgQ = useDebounce(orgQ, 300)
  const set = (patch: Draft) => setDraft(d => ({ ...d, ...patch }))

  const orgs = useQuery({ queryKey: ['announcement-orgs', dOrgQ], queryFn: () => listOrganizations({ q: dOrgQ, per_page: 20 }), enabled: draft.visibility === 'organisation', staleTime: 30_000 })
  const orgOptions = (orgs.data?.data ?? []).map(o => ({ value: String(o.id), label: o.name }))

  const issues = useMemo(() => validateAnnouncement(draft, 'publish'), [draft])
  const errorFor = (field: string) => tried ? issues.find(i => i.field === field)?.message : undefined
  const isPublic = draft.visibility === 'public'
  const scheduled = !!draft.publish_at && new Date(draft.publish_at) > new Date()

  const save = useMutation({
    mutationFn: async (action: 'draft' | 'publish') => {
      const saved = id ? await updateAnnouncement(id, draft) : await createAnnouncement(draft)
      setId(saved.id)
      if (action === 'publish') await publishAnnouncement(saved.id, scheduled ? draft.publish_at : null)
      return { saved, action }
    },
    onSuccess: ({ saved, action }) => {
      toast.success(action === 'publish' ? (scheduled ? 'Scheduled' : 'Published') : 'Draft saved')
      if (action === 'publish') router.push('/announcements')
      else if (!initial) router.replace(`/announcements/${saved.id}/edit`)
    },
    onError: () => toast.error('Could not save the announcement. Your changes are still here.'),
  })

  function submit(action: 'draft' | 'publish') {
    setTried(true)
    if (validateAnnouncement(draft, action).length) return toast.error('Some required information is missing.')
    save.mutate(action)
  }

  function setVisibility(visibility: NonNullable<Draft['visibility']>) {
    set({ visibility, placements: visibility === 'public' ? draft.placements : [], requires_acknowledgement: visibility === 'public' ? false : draft.requires_acknowledgement,
      audience: visibility === 'public' ? null : visibility === 'authenticated' ? { scope: 'all_authenticated', organisation_id: null, roles: [], user_ids: [], fleet_group_ids: [] } : { scope: 'organisation', organisation_id: draft.audience?.organisation_id ?? null, roles: [], user_ids: [], fleet_group_ids: [] } })
  }
  function setPlacement(p: Placement, on: boolean) {
    const rest = (draft.placements ?? []).filter(x => x.placement !== p)
    set({ placements: on ? [...rest, { placement: p, display_order: rest.length, featured: false, starts_at: null, ends_at: null }] : rest })
  }
  const patchPlacement = (p: Placement, patch: Partial<NonNullable<Draft['placements']>[number]>) => set({ placements: (draft.placements ?? []).map(x => x.placement === p ? { ...x, ...patch } : x) })

  if (!canManage) return <div className="space-y-4"><PageHeader title="Announcement" />
    <p role="alert" className="rounded-md border p-4 text-sm text-muted-foreground">You don’t have permission to create or edit announcements.</p></div>

  const readOnly = initial?.status === 'archived'
  const canPublishThis = !initial || allowedActions(initial.status).publish
  const saveLabel = initial && initial.status !== 'draft' ? 'Save changes' : 'Save draft'
  return <div className="space-y-6">
    <PageHeader title={initial ? 'Edit announcement' : 'New announcement'} description={initial ? `Status: ${STATUS_LABEL[initial.status]}` : 'Compose, preview, then save as a draft or publish.'}
      actions={<Button asChild variant="outline"><Link href="/announcements"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link></Button>} />
    {readOnly && <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm">Archived announcements are read-only. Duplicate it to reuse the content.</p>}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <fieldset disabled={readOnly || save.isPending} className="min-w-0 space-y-5">
        <Section n={1} title="Content" error={errorFor('type')}>
          <Field id="a-type" label="Type"><select id="a-type" className={selectCls} value={draft.type} onChange={e => set({ type: e.target.value as Draft['type'] })}>
            {ANNOUNCEMENT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></Field>
          <Field id="a-title" label="Title"><Input id="a-title" value={draft.title ?? ''} maxLength={120} onChange={e => set({ title: e.target.value })} aria-invalid={!!errorFor('title')} />
            {errorFor('title') && <p role="alert" className="mt-1 text-xs text-status-error">{errorFor('title')}</p>}</Field>
          <Field id="a-summary" label="Short summary (shown on cards and banners)"><Textarea id="a-summary" rows={2} maxLength={200} value={draft.summary ?? ''} onChange={e => set({ summary: e.target.value })} aria-invalid={!!errorFor('summary')} />
            <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span className="text-status-error">{errorFor('summary')}</span><span>{(draft.summary ?? '').length}/200</span></p></Field>
          <div><span id="a-body-l" className="mb-1.5 block text-xs font-medium">Main message</span>
            <RichTextEditor label="Main message" value={draft.body ?? ''} onChange={body => set({ body })} invalid={!!errorFor('body')} />
            {errorFor('body') && <p role="alert" className="mt-1 text-xs text-status-error">{errorFor('body')}</p>}</div>
        </Section>

        <Section n={2} title="Further information" hint="Optional. Pick an existing page or write a new one here. You never need to type a link for a page that doesn’t exist yet." error={errorFor('cta')}>
          <CtaPicker value={draft.cta ?? null} onChange={cta => set({ cta })} error={undefined} />
        </Section>

        <Section n={3} title="Audience" error={errorFor('visibility') ?? errorFor('audience')}>
          <Field id="a-vis" label="Who can see it"><select id="a-vis" className={selectCls} value={draft.visibility} onChange={e => setVisibility(e.target.value as NonNullable<Draft['visibility']>)}>
            {ANNOUNCEMENT_VISIBILITIES.map(v => <option key={v} value={v}>{VISIBILITY_LABEL[v]}{v === 'public' ? ' (anyone, no sign-in)' : ''}</option>)}</select></Field>
          {draft.visibility === 'organisation' && <>
            <div><span className="mb-1.5 block text-xs font-medium">Organisation</span>
              <SearchableSelect options={orgOptions} value={draft.audience?.organisation_id ?? undefined} onSearch={setOrgQ} isLoading={orgs.isFetching} placeholder="Select an organisation" searchPlaceholder="Search organisations…"
                onValueChange={v => set({ audience: { scope: 'organisation', organisation_id: v, roles: draft.audience?.roles ?? [], user_ids: [], fleet_group_ids: [] } })} /></div>
            <fieldset><legend className="mb-1.5 text-xs font-medium">Limit to roles (leave empty for everyone in the organisation)</legend>
              <div className="flex gap-4">{ROLES.map(([r, label]) => <label key={r} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.audience?.roles.includes(r) ?? false}
                onChange={e => { const roles = e.target.checked ? [...(draft.audience?.roles ?? []), r] : (draft.audience?.roles ?? []).filter(x => x !== r)
                  set({ audience: { scope: roles.length ? 'roles' : 'organisation', organisation_id: draft.audience?.organisation_id ?? null, roles, user_ids: [], fleet_group_ids: [] } }) }} />{label}</label>)}</div></fieldset>
          </>}
          {!isPublic && <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!draft.requires_acknowledgement} onChange={e => set({ requires_acknowledgement: e.target.checked })} />
            <span>Require acknowledgement<span className="block text-xs text-muted-foreground">Readers confirm they have understood it. Reading and acknowledging are tracked separately.</span></span></label>}
        </Section>

        {isPublic && <Section n={4} title="Website placements" hint="Publishing does not show it anywhere automatically. Choose each place." error={errorFor('placements')}>
          {PLACEMENTS.map(p => { const cur = draft.placements?.find(x => x.placement === p); return <div key={p} className="rounded-lg border p-3">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!cur} onChange={e => setPlacement(p, e.target.checked)} />{PLACEMENT_LABEL[p]}</label>
            {cur && <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field id={`o-${p}`} label="Display order"><Input id={`o-${p}`} type="number" min={0} value={cur.display_order} onChange={e => patchPlacement(p, { display_order: Math.max(0, Number(e.target.value) || 0) })} /></Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={cur.featured} onChange={e => patchPlacement(p, { featured: e.target.checked })} />Featured</label>
              <Field id={`s-${p}`} label="Show from (optional)"><Input id={`s-${p}`} type="datetime-local" value={toLocal(cur.starts_at)} onChange={e => patchPlacement(p, { starts_at: fromLocal(e.target.value) })} /></Field>
              <Field id={`e-${p}`} label="Show until (optional)"><Input id={`e-${p}`} type="datetime-local" value={toLocal(cur.ends_at)} onChange={e => patchPlacement(p, { ends_at: fromLocal(e.target.value) })} /></Field></div>}
          </div> })}
        </Section>}

        <Section n={isPublic ? 5 : 4} title="Schedule" hint="Leave the publish time empty to go live as soon as you publish." error={errorFor('expires_at')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="a-pub" label="Publish at"><Input id="a-pub" type="datetime-local" value={toLocal(draft.publish_at)} onChange={e => set({ publish_at: fromLocal(e.target.value) })} /></Field>
            <Field id="a-exp" label="Expires at (optional)"><Input id="a-exp" type="datetime-local" value={toLocal(draft.expires_at)} onChange={e => set({ expires_at: fromLocal(e.target.value) })} /></Field></div>
        </Section>
      </fieldset>

      <aside className="space-y-4 xl:sticky xl:top-2 xl:self-start">
        <AnnouncementPreview draft={draft} />
        <div className="rounded-xl border bg-card p-4" aria-live="polite">
          <h2 className="mb-2 text-sm font-semibold">Ready to publish?</h2>
          {issues.length === 0 ? <p className="flex items-center gap-2 text-sm text-status-success"><CheckCircle2 className="h-4 w-4" />Everything required is filled in.</p>
            : <ul className="space-y-1.5 text-sm">{issues.map(i => <li key={i.field + i.message} className="flex gap-2 text-muted-foreground"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />{i.message}</li>)}</ul>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" disabled={save.isPending || readOnly} onClick={() => submit('draft')}>{save.isPending && save.variables === 'draft' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}{saveLabel}</Button>
          {!canPublishThis ? null : canPublish ? <Button type="button" disabled={save.isPending || readOnly} onClick={() => submit('publish')}>{save.isPending && save.variables === 'publish' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}{scheduled ? 'Schedule' : 'Publish now'}</Button>
            : <p className="self-center text-xs text-muted-foreground">You can save drafts. Publishing needs the publish permission.</p>}
        </div>
      </aside>
    </div>
  </div>
}
