'use client'

import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ExternalLink, FilePlus2, FileText, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermission } from '@/hooks/usePermission'
import { createPage, searchPages, type InfoPage } from '../pages-api'
import { CTA_LABELS, type AnnouncementCta } from '../types'
import { isSafeExternalUrl, isValidSlug, slugify } from '../lib'
import { RichTextEditor } from './RichTextEditor'

type Mode = 'none' | 'existing' | 'new' | 'external'
const MODES: [Mode, string][] = [['none', 'No button'], ['existing', 'Existing page'], ['new', 'Create new page'], ['external', 'External link']]
const toCta = (label: string, page: InfoPage): AnnouncementCta => ({ label, destination: { kind: 'page', page_id: page.id, title: page.title, url: page.url } })

interface Props { value: AnnouncementCta | null; onChange: (cta: AnnouncementCta | null) => void; error?: string }

export function CtaPicker({ value, onChange, error }: Props) {
  const dest = value?.destination
  const [mode, setMode] = useState<Mode>(!dest || dest.kind === 'none' ? 'none' : dest.kind === 'page' ? 'existing' : 'external')
  const label = value?.label || CTA_LABELS[0]
  const choose = (m: Mode) => { setMode(m); if (m === 'none') onChange(null) }

  return <div className="space-y-3">
    <div role="radiogroup" aria-label="Where should the button lead?" className="flex flex-wrap gap-2">
      {MODES.map(([m, text]) => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => choose(m)}
        className={`rounded-md border px-3 py-1.5 text-sm ${mode === m ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted'}`}>{text}</button>)}
    </div>
    {mode !== 'none' && <div className="max-w-xs"><label htmlFor="cta-label" className="mb-1.5 block text-xs font-medium">Button label</label>
      <select id="cta-label" value={label} onChange={e => value && onChange({ ...value, label: e.target.value })} disabled={!value} className="h-9 w-full rounded-md border bg-background px-3 text-sm">
        {CTA_LABELS.map(l => <option key={l}>{l}</option>)}</select></div>}
    {mode === 'existing' && <ExistingPage selected={dest?.kind === 'page' ? dest : null} onPick={p => onChange(toCta(label, p))} onClear={() => onChange(null)} />}
    {mode === 'new' && <NewPage onCreated={p => { onChange(toCta(label, p)); setMode('existing') }} />}
    {mode === 'external' && <div><label htmlFor="cta-url" className="mb-1.5 block text-xs font-medium">Link address</label>
      <Input id="cta-url" inputMode="url" placeholder="https://example.com/offer" value={dest?.kind === 'external' ? dest.url : ''}
        onChange={e => onChange({ label, destination: { kind: 'external', url: e.target.value } })}
        aria-invalid={dest?.kind === 'external' && !!dest.url && !isSafeExternalUrl(dest.url)} />
      <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><ExternalLink className="h-3 w-3" />This leads outside EonsFleet and is labelled that way for readers.</p></div>}
    {error && <p role="alert" className="text-xs text-status-error">{error}</p>}
  </div>
}

function ExistingPage({ selected, onPick, onClear }: { selected: { title: string | null; url: string | null } | null; onPick: (p: InfoPage) => void; onClear: () => void }) {
  const [q, setQ] = useState('')
  const dq = useDebounce(q, 250)
  const { data, isFetching, isError } = useQuery({ queryKey: ['announcement-pages', dq], queryFn: () => searchPages(dq), enabled: !selected, staleTime: 15_000 })
  if (selected) return <div className="flex items-center justify-between gap-3 rounded-md border bg-muted/40 px-3 py-2 text-sm">
    <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-primary" /><span className="truncate font-medium">{selected.title}</span><span className="truncate text-xs text-muted-foreground">{selected.url}</span></span>
    <Button type="button" size="sm" variant="ghost" onClick={onClear} aria-label="Choose a different page"><X className="h-4 w-4" /></Button></div>
  return <div className="space-y-2">
    <Input aria-label="Search pages" placeholder="Search pages by title…" value={q} onChange={e => setQ(e.target.value)} />
    <ul aria-label="Pages" className="max-h-48 divide-y overflow-y-auto rounded-md border">
      {isFetching && <li className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Searching…</li>}
      {isError && <li className="px-3 py-2 text-sm text-status-error">Could not load pages.</li>}
      {!isFetching && !isError && !data?.length && <li className="px-3 py-2 text-sm text-muted-foreground">No pages found. Use “Create new page” instead.</li>}
      {data?.map(p => <li key={p.id}><button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-muted">
        <span className="min-w-0"><span className="block truncate font-medium">{p.title}</span><span className="block truncate text-xs text-muted-foreground">{p.url}</span></span>
        <span className="shrink-0 text-xs capitalize text-muted-foreground">{p.status}</span></button></li>)}
    </ul></div>
}

function NewPage({ onCreated }: { onCreated: (p: InfoPage) => void }) {
  const canPublishPage = usePermission('admin.pages.publish')
  const [title, setTitle] = useState('')
  const [slug, setSlug] = useState('')
  const [slugTouched, setSlugTouched] = useState(false)
  const [body, setBody] = useState('')
  const [status, setStatus] = useState<'draft' | 'published'>('draft')
  const [tried, setTried] = useState(false)
  const effectiveSlug = slugTouched ? slug : slugify(title)
  const problems = { title: !title.trim() && 'Add a page title.', slug: !isValidSlug(effectiveSlug) && 'Use lowercase letters, numbers and hyphens.', body: !body.trim() && 'Add the page content.' }
  const create = useMutation({
    mutationFn: () => createPage({ title: title.trim(), slug: effectiveSlug, body, status: canPublishPage ? status : 'draft' }),
    onSuccess: p => { toast.success(`Page “${p.title}” created and linked`); onCreated(p) },
    onError: () => toast.error('Could not create the page. The slug may already be in use.'),
  })
  const submit = () => { setTried(true); if (!Object.values(problems).some(Boolean)) create.mutate() }
  const err = (k: keyof typeof problems) => tried && problems[k] ? <p role="alert" className="mt-1 text-xs text-status-error">{problems[k]}</p> : null

  return <fieldset className="space-y-3 rounded-lg border bg-muted/20 p-4">
    <legend className="flex items-center gap-1.5 px-1 text-sm font-medium"><FilePlus2 className="h-4 w-4" />New information page</legend>
    <p className="text-xs text-muted-foreground">No address needed. The button links to this page automatically once it is created.</p>
    <div><label htmlFor="np-title" className="mb-1.5 block text-xs font-medium">Page title</label><Input id="np-title" value={title} onChange={e => setTitle(e.target.value)} aria-invalid={tried && !!problems.title} />{err('title')}</div>
    <div><label htmlFor="np-slug" className="mb-1.5 block text-xs font-medium">URL slug</label>
      <div className="flex items-center gap-1 text-sm"><span className="text-muted-foreground">/</span><Input id="np-slug" value={effectiveSlug} onChange={e => { setSlugTouched(true); setSlug(slugify(e.target.value)) }} aria-invalid={tried && !!problems.slug} /></div>{err('slug')}</div>
    <div><span className="mb-1.5 block text-xs font-medium" id="np-body-label">Page content</span><RichTextEditor value={body} onChange={setBody} label="Page content" invalid={tried && !!problems.body} />{err('body')}</div>
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><label htmlFor="np-status" className="mb-1.5 block text-xs font-medium">Save as</label>
        <select id="np-status" value={canPublishPage ? status : 'draft'} disabled={!canPublishPage} onChange={e => setStatus(e.target.value as 'draft' | 'published')} className="h-9 rounded-md border bg-background px-3 text-sm">
          <option value="draft">Draft</option><option value="published">Published</option></select>
        {!canPublishPage && <p className="mt-1 text-xs text-muted-foreground">You can save drafts only.</p>}</div>
      <Button type="button" onClick={submit} disabled={create.isPending}>{create.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create page &amp; use it</Button>
    </div></fieldset>
}
