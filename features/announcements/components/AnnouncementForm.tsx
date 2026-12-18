'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { AlertCircle, AlertTriangle, ArrowLeft, CheckCircle2, Loader2, Save, Send, Undo2 } from 'lucide-react'
import { PageHeader } from '@/components/shared/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { apiErrorMessage } from '@/lib/connectivity'
import { announcementMediaBase, copyAnnouncement, createAnnouncement, publishAnnouncement, savePlacements, unscheduleAnnouncement, updateAnnouncement } from '../api'
import { useIsSuperAdmin } from '../hooks'
import { allowedActions, emptyDraft, isPrivate, PLACEMENT_LABEL, STATUS_LABEL, toDraft, TYPE_LABEL, validateAnnouncement, VISIBILITY_LABEL } from '../lib'
import { ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES, PLACEMENTS, type Announcement, type AnnouncementDraft, type AnnouncementPlacement, type InfoPage, type Placement } from '../types'
import { AnnouncementPreview } from './AnnouncementPreview'
import { AudiencePicker } from './AudiencePicker'
import { CtaPicker } from './CtaPicker'
import { MediaManager } from './MediaManager'
import { RichTextEditor } from './RichTextEditor'

const toLocal = (iso: string | null | undefined) => { if (!iso) return ''; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const fromLocal = (v: string) => v ? new Date(v).toISOString() : null
const selectCls = 'h-9 w-full rounded-md border bg-background px-3 text-sm'

function Section({ n, title, hint, children, error }: { n: number; title: string; hint?: string; children: React.ReactNode; error?: string }) {
  return <section aria-labelledby={`s${n}`} className="rounded-xl border bg-card p-5">
    <h2 id={`s${n}`} className="flex items-center gap-2 text-base font-semibold"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs text-primary">{n}</span>{title}</h2>
    {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
    <div className="mt-4 space-y-4">{children}</div>
    {error && <p role="alert" className="mt-3 text-xs text-status-error">{error}</p>}
  </section>
}
const Field = ({ id, label, children }: { id: string; label: string; children: React.ReactNode }) => <div><label htmlFor={id} className="mb-1.5 block text-xs font-medium">{label}</label>{children}</div>

export default function AnnouncementForm({ initial }: { initial?: Announcement }) {
  const router = useRouter()
  const isSuper = useIsSuperAdmin()
  const [id, setId] = useState(initial?.id ?? null)
  const [status, setStatus] = useState(initial?.status ?? 'draft')
  const [draft, setDraft] = useState<AnnouncementDraft>(initial ? toDraft(initial) : emptyDraft())
  const [orgName, setOrgName] = useState(initial?.organization_name ?? null)
  const [page, setPage] = useState<InfoPage | null>(initial?.page ?? null)
  const [ctaLabel, setCtaLabel] = useState(initial?.cta_label ?? '')
  const [publicationError, setPublicationError] = useState(initial?.publication_error ?? null)
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<AnnouncementDraft>) => setDraft(d => ({ ...d, ...patch }))

  const can = allowedActions(status)
  const editable = status === 'draft'
  const isPublic = draft.visibility === 'public'
  const orgSpecific = draft.visibility === 'organization_specific'
  const issues = useMemo(() => validateAnnouncement(draft, 'publish'), [draft])
  const errorFor = (field: string) => tried ? issues.find(i => i.field === field)?.message : undefined
  const scheduled = !!draft.publish_at && new Date(draft.publish_at) > new Date()

  /** Create or update the draft, then the placements (public drafts only). Returns the saved record. */
  async function persist() {
    const saved = id ? await updateAnnouncement(id, draft) : await createAnnouncement(draft)
    setId(saved.id); setStatus(saved.status); setPublicationError(saved.publication_error)
    if (isPublic) await savePlacements(saved.id, draft.placements)
    return saved
  }

  const save = useMutation({
    mutationFn: async (action: 'draft' | 'publish') => {
      const saved = await persist()
      if (action === 'publish') return { saved: await publishAnnouncement(saved.id), action }
      return { saved, action }
    },
    onSuccess: ({ saved, action }) => {
      setStatus(saved.status)
      if (action === 'publish') { toast.success(saved.status === 'scheduled' ? 'Scheduled' : 'Published'); router.push('/announcements') }
      else toast.success('Draft saved')
    },
    onError: e => toast.error(apiErrorMessage(e, 'Could not save the announcement. Your changes are still here.')),
  })
  const unschedule = useMutation({
    mutationFn: () => unscheduleAnnouncement(id!),
    onSuccess: a => { setStatus(a.status); toast.success('Back to draft. You can edit it now.') },
    onError: e => toast.error(apiErrorMessage(e, 'Could not unschedule.')),
  })
  const copy = useMutation({
    mutationFn: () => copyAnnouncement(id!),
    onSuccess: a => { toast.success('Copied as a draft'); router.push(`/announcements/${a.id}/edit`) },
    onError: e => toast.error(apiErrorMessage(e, 'Could not copy.')),
  })

  function submit(action: 'draft' | 'publish') {
    setTried(true)
    if (validateAnnouncement(draft, action).length) return toast.error('Some required information is missing.')
    save.mutate(action)
  }
  /** Pages and media need a saved draft; save it first when the editor is still new. */
  async function ensureDraft() {
    setTried(true)
    if (validateAnnouncement(draft, 'draft').length) { toast.error('Add a title first, then continue.'); return null }
    if (id) return id
    try { const saved = await persist(); toast.success('Draft saved'); return saved.id } catch (e) { toast.error(apiErrorMessage(e, 'Could not save the draft.')); return null }
  }

  function setType(type: AnnouncementDraft['type']) {
    set({ type, ...(type === 'operational_announcement' ? { visibility: 'organization_specific' as const, placements: [], requires_acknowledgement: draft.requires_acknowledgement } : {}) })
  }
  function setVisibility(visibility: AnnouncementDraft['visibility']) {
    set({ visibility, placements: visibility === 'public' ? draft.placements : [], requires_acknowledgement: visibility === 'public' ? false : draft.requires_acknowledgement,
      ...(visibility === 'organization_specific' ? {} : { organization_id: null, audience: null }) })
  }
  function setPlacement(p: Placement, on: boolean) {
    const rest = draft.placements.filter(x => x.placement !== p)
    set({ placements: on ? [...rest, { placement: p, display_order: rest.length, is_featured: false }] : rest })
  }
  const patchPlacement = (p: Placement, patch: Partial<AnnouncementPlacement>) => set({ placements: draft.placements.map(x => x.placement === p ? { ...x, ...patch } : x) })

  if (!isSuper) return <div className="space-y-4"><PageHeader title="Announcement" />
    <p role="alert" className="rounded-md border p-4 text-sm text-muted-foreground">Announcements are managed by platform super-admins.</p></div>

  const mediaBase = id ? announcementMediaBase(id) : null
  return <div className="space-y-6">
    <PageHeader title={initial ? (editable ? 'Edit announcement' : 'Announcement') : 'New announcement'} description={id ? `Status: ${STATUS_LABEL[status]}` : 'Compose, preview, then save as a draft or publish.'}
      actions={<Button asChild variant="outline"><Link href="/announcements"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link></Button>} />

    {publicationError && <div role="alert" className="flex gap-2 rounded-md border border-status-warning/40 bg-status-warning-surface p-3 text-sm"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
      <span><strong className="font-medium">Scheduled publication failed and it went back to draft.</strong> {publicationError}</span></div>}
    {status === 'scheduled' && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3 text-sm">
      <span>Scheduled{draft.publish_at ? ` for ${new Date(draft.publish_at).toLocaleString()}` : ''}. Unschedule it to make changes.</span>
      <Button size="sm" variant="outline" disabled={unschedule.isPending} onClick={() => unschedule.mutate()}>{unschedule.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Undo2 className="mr-2 h-4 w-4" />}Unschedule</Button></div>}
    {!editable && status !== 'scheduled' && <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-md border bg-muted/40 p-3 text-sm">
      <span>{STATUS_LABEL[status]} announcements can’t be edited. Make a copy to reuse the content as a new draft.</span>
      <span className="flex gap-2">{can.metrics && id && <Button asChild size="sm" variant="outline"><Link href={`/announcements/${id}`}>View metrics</Link></Button>}
        <Button size="sm" disabled={copy.isPending} onClick={() => copy.mutate()}>{copy.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Make a copy</Button></span></div>}

    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
      <fieldset disabled={!editable || save.isPending} className="min-w-0 space-y-5">
        <Section n={1} title="Content">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="a-type" label="Type"><select id="a-type" className={selectCls} value={draft.type} onChange={e => setType(e.target.value as AnnouncementDraft['type'])}>
              {ANNOUNCEMENT_TYPES.map(t => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></Field>
            <Field id="a-vis" label="Who can see it"><select id="a-vis" className={selectCls} value={draft.visibility} onChange={e => setVisibility(e.target.value as AnnouncementDraft['visibility'])}>
              {ANNOUNCEMENT_VISIBILITIES.map(v => <option key={v} value={v} disabled={draft.type === 'operational_announcement' && v !== 'organization_specific'}>{VISIBILITY_LABEL[v]}{v === 'public' ? ' (anyone, no sign-in)' : ''}</option>)}</select>
              {draft.type === 'operational_announcement' && <p className="mt-1 text-xs text-muted-foreground">Operational announcements always go to one organization.</p>}</Field>
          </div>
          <Field id="a-title" label="Title"><Input id="a-title" value={draft.title} maxLength={120} onChange={e => set({ title: e.target.value })} aria-invalid={!!errorFor('title')} />
            {errorFor('title') && <p role="alert" className="mt-1 text-xs text-status-error">{errorFor('title')}</p>}</Field>
          <Field id="a-summary" label="Short summary (shown on cards and banners)"><Textarea id="a-summary" rows={2} maxLength={200} value={draft.summary} onChange={e => set({ summary: e.target.value })} aria-invalid={!!errorFor('summary')} />
            <p className="mt-1 flex justify-between text-xs text-muted-foreground"><span className="text-status-error">{errorFor('summary')}</span><span>{draft.summary.length}/200</span></p></Field>
          <div><span className="mb-1.5 block text-xs font-medium">Main message</span>
            <RichTextEditor label="Main message" value={draft.body_html} onChange={body_html => set({ body_html })} invalid={!!errorFor('body_html')} />
            {errorFor('body_html') && <p role="alert" className="mt-1 text-xs text-status-error">{errorFor('body_html')}</p>}</div>
        </Section>

        {orgSpecific && <Section n={2} title="Audience" error={errorFor('visibility')}>
          <AudiencePicker organizationId={draft.organization_id} organizationName={orgName} audience={draft.audience} error={errorFor('organization_id') ?? errorFor('audience')}
            onOrganization={(oid, name) => { set({ organization_id: oid }); setOrgName(name) }} onAudience={audience => set({ audience })} />
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={draft.requires_acknowledgement} onChange={e => set({ requires_acknowledgement: e.target.checked })} />
            <span>Require acknowledgement<span className="block text-xs text-muted-foreground">Readers confirm they understood it. Reading and acknowledging are tracked separately.</span></span></label>
        </Section>}
        {draft.visibility === 'authenticated' && <Section n={2} title="Audience" hint="Every signed-in customer user will see this.">
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={draft.requires_acknowledgement} onChange={e => set({ requires_acknowledgement: e.target.checked })} />
            <span>Require acknowledgement<span className="block text-xs text-muted-foreground">Readers confirm they understood it. Reading and acknowledging are tracked separately.</span></span></label>
        </Section>}

        {isPublic && <Section n={2} title="Website placements" hint="Optional. Without a placement it still appears in the public list. Publishing never adds it anywhere automatically." error={errorFor('placements')}>
          {PLACEMENTS.map(p => { const cur = draft.placements.find(x => x.placement === p); return <div key={p} className="rounded-lg border p-3">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={!!cur} onChange={e => setPlacement(p, e.target.checked)} />{PLACEMENT_LABEL[p]}</label>
            {cur && <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field id={`o-${p}`} label="Display order"><Input id={`o-${p}`} type="number" min={0} value={cur.display_order} onChange={e => patchPlacement(p, { display_order: Math.max(0, Number(e.target.value) || 0) })} /></Field>
              <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={cur.is_featured} onChange={e => patchPlacement(p, { is_featured: e.target.checked })} />Featured</label></div>}
          </div> })}
        </Section>}

        <Section n={3} title="Images and video" hint="Use a desktop and a mobile image for banners. Video uses “inline”, with an optional poster.">
          {mediaBase ? <MediaManager base={mediaBase} /> : <SaveFirst what="media" onSave={() => void ensureDraft()} />}
        </Section>

        <Section n={4} title="Further information" hint="Optional. Pick an existing page or write a new one here. You never type a link.">
          <CtaPicker announcementId={id} page={page} ctaLabel={ctaLabel} ensureDraft={ensureDraft} onChange={(p, l) => { setPage(p); setCtaLabel(l) }} />
          {isPublic && <p className="text-xs text-muted-foreground">Public announcements can only link to platform pages that are public.</p>}
        </Section>

        <Section n={5} title="Schedule" hint="Leave the publish time empty to go live as soon as you publish." error={errorFor('expires_at')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="a-pub" label="Publish at"><Input id="a-pub" type="datetime-local" value={toLocal(draft.publish_at)} onChange={e => set({ publish_at: fromLocal(e.target.value) })} /></Field>
            <Field id="a-exp" label="Expires at (optional)"><Input id="a-exp" type="datetime-local" value={toLocal(draft.expires_at)} onChange={e => set({ expires_at: fromLocal(e.target.value) })} /></Field></div>
        </Section>
      </fieldset>

      <aside className="space-y-4 xl:sticky xl:top-2 xl:self-start">
        <AnnouncementPreview draft={draft} ctaLabel={page ? ctaLabel || page.cta_label || 'Learn More' : null} mediaBase={mediaBase} />
        {editable && <>
          <div className="rounded-xl border bg-card p-4" aria-live="polite">
            <h2 className="mb-2 text-sm font-semibold">Ready to publish?</h2>
            {issues.length === 0 ? <p className="flex items-center gap-2 text-sm text-status-success"><CheckCircle2 className="h-4 w-4" />Everything required is filled in.</p>
              : <ul className="space-y-1.5 text-sm">{issues.map(i => <li key={i.field + i.message} className="flex gap-2 text-muted-foreground"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />{i.message}</li>)}</ul>}
            {isPrivate(draft.visibility) && <p className="mt-2 text-xs text-muted-foreground">On publishing, the audience is fixed and in-app and push notifications go out to them.</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={save.isPending} onClick={() => submit('draft')}>{save.isPending && save.variables === 'draft' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save draft</Button>
            <Button type="button" disabled={save.isPending} onClick={() => submit('publish')}>{save.isPending && save.variables === 'publish' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}{scheduled ? 'Schedule' : 'Publish now'}</Button>
          </div>
        </>}
      </aside>
    </div>
  </div>
}

function SaveFirst({ what, onSave }: { what: string; onSave: () => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
    <span>Uploading {what} needs a saved draft.</span><Button type="button" size="sm" variant="outline" onClick={onSave}>Save draft to continue</Button></div>
}
