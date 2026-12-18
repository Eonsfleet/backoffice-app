'use client'

import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { FilePlus2, FileText, Loader2, Pencil, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { apiErrorMessage } from '@/lib/connectivity'
import { createPage, pageMediaBase, searchPages, setCta, updatePage } from '../api'
import { isValidSlug, slugify } from '../lib'
import { CTA_LABELS, type InfoPage } from '../types'
import { MediaManager } from './MediaManager'
import { RichTextEditor } from './RichTextEditor'

interface Props {
  /** Pages attach to a saved draft, so there is no id until the first save. */
  announcementId: string | null
  page: InfoPage | null
  ctaLabel: string
  /** Saves the draft if needed and returns its id (null when the draft is not valid yet). */
  ensureDraft: () => Promise<string | null>
  onChange: (page: InfoPage | null, ctaLabel: string) => void
  disabled?: boolean
}

type Mode = 'idle' | 'existing' | 'new' | 'edit'

export function CtaPicker({ announcementId, page, ctaLabel, ensureDraft, onChange, disabled }: Props) {
  const [mode, setMode] = useState<Mode>('idle')
  const [busy, setBusy] = useState(false)
  const label = ctaLabel || CTA_LABELS[0]

  async function begin(next: 'existing' | 'new') {
    setBusy(true)
    try { if (await ensureDraft()) setMode(next) } finally { setBusy(false) }
  }

  const relabel = useMutation({
    mutationFn: (next: string) => setCta(announcementId!, page!.id, next).then(() => next),
    onSuccess: next => onChange(page, next),
    onError: e => toast.error(apiErrorMessage(e, 'Could not change the button label.')),
  })
  const clear = useMutation({
    mutationFn: () => setCta(announcementId!, null),
    onSuccess: () => { onChange(null, ''); setMode('idle') },
    onError: e => toast.error(apiErrorMessage(e, 'Could not remove the page link.')),
  })

  return <fieldset disabled={disabled} className="space-y-3">
    {page && mode !== 'edit' && <div className="space-y-3">
      <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2 text-sm">
        <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-primary" />
          <span className="truncate font-medium">{page.title}</span><span className="truncate text-xs text-muted-foreground">/{page.slug}</span>
          <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs capitalize">{page.status}</span></span>
        <span className="flex shrink-0 gap-1">
          <Button type="button" size="sm" variant="ghost" onClick={() => setMode('edit')}><Pencil className="mr-1.5 h-3.5 w-3.5" />Edit page</Button>
          <Button type="button" size="sm" variant="ghost" aria-label="Remove the page link" onClick={() => clear.mutate()} disabled={clear.isPending}><X className="h-4 w-4" /></Button></span>
      </div>
      <div className="max-w-xs"><label htmlFor="cta-label" className="mb-1.5 block text-xs font-medium">Button label</label>
        <select id="cta-label" value={label} onChange={e => relabel.mutate(e.target.value)} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
          {CTA_LABELS.map(l => <option key={l}>{l}</option>)}</select></div>
      {page.status === 'draft' && <p className="text-xs text-muted-foreground">This page is a draft. It is published automatically when the announcement is published.</p>}
    </div>}

    {!page && mode === 'idle' && <div className="space-y-2">
      <p className="text-sm text-muted-foreground">No button. The announcement shows without a link.</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void begin('existing')}>{busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Use an existing page</Button>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => void begin('new')}><FilePlus2 className="mr-2 h-4 w-4" />Create a new page</Button></div>
      {!announcementId && <p className="text-xs text-muted-foreground">Pages attach to a saved draft, so choosing one saves your draft first.</p>}
    </div>}

    {!page && mode === 'existing' && announcementId && <ExistingPage announcementId={announcementId} label={label}
      onPick={p => { onChange(p, label); setMode('idle') }} onCancel={() => setMode('idle')} />}
    {!page && mode === 'new' && announcementId && <PageForm announcementId={announcementId} label={label}
      onSaved={p => { onChange(p, label); setMode('edit') }} onCancel={() => setMode('idle')} />}
    {page && mode === 'edit' && announcementId && <PageForm announcementId={announcementId} label={label} page={page}
      onSaved={p => { onChange(p, label); setMode('idle') }} onCancel={() => setMode('idle')} />}
  </fieldset>
}

function ExistingPage({ announcementId, label, onPick, onCancel }: { announcementId: string; label: string; onPick: (p: InfoPage) => void; onCancel: () => void }) {
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 250)
  const { data, isFetching, isError } = useQuery({ queryKey: ['announcement-pages', announcementId, dq], queryFn: () => searchPages(announcementId, dq), staleTime: 15_000 })
  const pick = useMutation({
    mutationFn: (p: InfoPage) => setCta(announcementId, p.id, label).then(() => p),
    onSuccess: p => { toast.success(`Linked to “${p.title}”`); onPick({ ...p, cta_label: label }) },
    onError: e => toast.error(apiErrorMessage(e, 'That page cannot be used for this announcement.')),
  })
  return <div className="space-y-2">
    <div className="flex gap-2"><Input aria-label="Search pages" placeholder="Search pages by title…" value={q} onChange={e => setQ(e.target.value)} autoFocus />
      <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button></div>
    <ul aria-label="Pages" className="max-h-52 divide-y overflow-y-auto rounded-md border">
      {isFetching && <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Searching…</li>}
      {isError && <li className="px-3 py-2 text-sm text-status-error">Could not load pages.</li>}
      {!isFetching && !isError && !data?.length && <li className="px-3 py-2 text-sm text-muted-foreground">No matching pages. Create a new one instead.</li>}
      {data?.map(p => <li key={p.id}><button type="button" disabled={pick.isPending} onClick={() => pick.mutate(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-60">
        <span className="min-w-0"><span className="block truncate font-medium">{p.title}</span><span className="block truncate text-xs text-muted-foreground">/{p.slug}</span></span>
        <span className="shrink-0 text-xs capitalize text-muted-foreground">{p.status}</span></button></li>)}
    </ul></div>
}

function PageForm({ announcementId, label, page, onSaved, onCancel }: { announcementId: string; label: string; page?: InfoPage; onSaved: (p: InfoPage) => void; onCancel: () => void }) {
  const editing = !!page
  const [title, setTitle] = useState(page?.title ?? '')
  const [slug, setSlug] = useState(page?.slug ?? '')
  const [slugTouched, setSlugTouched] = useState(editing)
  const [body, setBody] = useState(page?.body_html ?? '')
  const [tried, setTried] = useState(false)
  const effectiveSlug = slugTouched ? slug : slugify(title)
  const problems = { title: !title.trim() && 'Add a page title.', slug: !isValidSlug(effectiveSlug) && 'Use lowercase letters, numbers and hyphens.', body: !body.trim() && 'Add the page content.' }

  const save = useMutation({
    mutationFn: () => editing
      ? updatePage(announcementId, page!.id, { title: title.trim(), slug: effectiveSlug, body_html: body })
      : createPage(announcementId, { title: title.trim(), slug: effectiveSlug, body_html: body, cta_label: label }),
    onSuccess: p => { toast.success(editing ? 'Page updated' : `Page “${p.title}” created and linked`); onSaved({ ...p, media: p.media.length ? p.media : page?.media ?? [] }) },
    onError: e => toast.error(apiErrorMessage(e, 'Could not save the page. The slug may already be in use.')),
  })
  const submit = () => { setTried(true); if (!Object.values(problems).some(Boolean)) save.mutate() }
  const err = (k: keyof typeof problems) => tried && problems[k] ? <p role="alert" className="mt-1 text-xs text-status-error">{problems[k]}</p> : null

  return <div className="space-y-3 rounded-lg border bg-muted/20 p-4" role="group" aria-label={editing ? 'Edit information page' : 'New information page'}>
    <p className="flex items-center gap-1.5 text-sm font-medium"><FilePlus2 className="h-4 w-4" />{editing ? 'Edit page' : 'New information page'}</p>
    {!editing && <p className="text-xs text-muted-foreground">No address needed. It is saved as a draft and linked to this announcement automatically.</p>}
    <div><label htmlFor="np-title" className="mb-1.5 block text-xs font-medium">Page title</label><Input id="np-title" value={title} onChange={e => setTitle(e.target.value)} aria-invalid={tried && !!problems.title} />{err('title')}</div>
    <div><label htmlFor="np-slug" className="mb-1.5 block text-xs font-medium">URL slug</label>
      <div className="flex items-center gap-1 text-sm"><span className="text-muted-foreground">/</span><Input id="np-slug" value={effectiveSlug} onChange={e => { setSlugTouched(true); setSlug(slugify(e.target.value)) }} aria-invalid={tried && !!problems.slug} /></div>{err('slug')}</div>
    <div><span className="mb-1.5 block text-xs font-medium">Page content</span><RichTextEditor value={body} onChange={setBody} label="Page content" invalid={tried && !!problems.body} />{err('body')}</div>
    {editing && <div><span className="mb-1.5 block text-xs font-medium">Page images and video</span><MediaManager base={pageMediaBase(announcementId, page!.id)} label="Page media" /></div>}
    {!editing && <p className="text-xs text-muted-foreground">You can add images and video to the page right after it is created.</p>}
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" onClick={onCancel}>{editing ? 'Close' : 'Cancel'}</Button>
      <Button type="button" onClick={submit} disabled={save.isPending}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{editing ? 'Save page' : 'Create page & use it'}</Button></div>
  </div>
}
