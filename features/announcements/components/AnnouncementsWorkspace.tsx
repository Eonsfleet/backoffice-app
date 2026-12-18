'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'
import { Archive, BarChart3, Copy, Megaphone, Pencil, Plus, Send, Undo2 } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable } from '@/components/shared/DataTable'
import { FilterBar } from '@/components/shared/FilterBar'
import { PageHeader } from '@/components/shared/PageHeader'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Timestamp } from '@/components/shared/Timestamp'
import { Button } from '@/components/ui/button'
import { useDebounce } from '@/hooks/useDebounce'
import { useUrlListState } from '@/hooks/useUrlListState'
import { apiErrorMessage } from '@/lib/connectivity'
import { archiveAnnouncement, copyAnnouncement, listAnnouncements, publishAnnouncement, unscheduleAnnouncement } from '../api'
import { useIsSuperAdmin } from '../hooks'
import { allowedActions, excerpt, filterAnnouncements, PLACEMENT_LABEL, STATUS_LABEL, TYPE_LABEL, VISIBILITY_LABEL } from '../lib'
import { ANNOUNCEMENT_STATUSES, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES, type Announcement } from '../types'

const PAGE_SIZE = 15
const FETCH_CAP = 100
const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm sm:w-48'

type Pending = { kind: 'publish' | 'archive' | 'unschedule'; item: Announcement } | null
const httpStatus = (e: unknown) => (e as { response?: { status?: number } } | null)?.response?.status
const iconLink = 'inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground'

export default function AnnouncementsWorkspace() {
  const { search, page, status, getFilter, setFilter, setSearch, setStatus, setPage, reset } = useUrlListState()
  const q = useDebounce(search, 300)
  const type = getFilter('type')
  const visibility = getFilter('visibility')
  const isSuper = useIsSuperAdmin()
  const client = useQueryClient()
  const [pending, setPending] = useState<Pending>(null)

  const query = useQuery({ queryKey: ['announcements'], queryFn: listAnnouncements, staleTime: 15_000 })
  const refresh = () => client.invalidateQueries({ queryKey: ['announcements'] })

  const copy = useMutation({
    mutationFn: (item: Announcement) => copyAnnouncement(item.id),
    onSuccess: () => { toast.success('Copied as a new draft'); void refresh() },
    onError: e => toast.error(apiErrorMessage(e, 'Could not copy the announcement.')),
  })

  const filtered = useMemo(() => filterAnnouncements(query.data?.announcements ?? [], { q, status, type, visibility }), [query.data, q, status, type, visibility])
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const pageIndex = Math.min(page, pageCount) - 1
  const rows = filtered.slice(pageIndex * PAGE_SIZE, (pageIndex + 1) * PAGE_SIZE)
  const truncated = (query.data?.total ?? 0) > FETCH_CAP

  const columns: ColumnDef<Announcement, unknown>[] = [
    { id: 'title', header: 'Announcement', cell: ({ row: { original: a } }) => <div className="max-w-xs">
      <Link href={allowedActions(a.status).edit && a.status === 'draft' ? `/announcements/${a.id}/edit` : `/announcements/${a.id}`} className="font-medium hover:underline">{a.title}</Link>
      <p className="line-clamp-1 text-xs text-muted-foreground">{a.summary ?? excerpt(a.body_html, 90)}</p>
    </div> },
    { id: 'audience', header: 'Type & audience', cell: ({ row: { original: a } }) => <div>
      <p>{TYPE_LABEL[a.type]}</p>
      <p className="text-xs text-muted-foreground">{VISIBILITY_LABEL[a.visibility]}{a.organization_name ? ` · ${a.organization_name}` : ''}</p>
    </div> },
    { id: 'placements', header: 'Placements', cell: ({ row: { original: a } }) => a.visibility !== 'public' ? <span className="text-muted-foreground">—</span>
      : a.placements.length ? <span className="line-clamp-2 max-w-40 text-sm">{a.placements.map(p => PLACEMENT_LABEL[p.placement]).join(', ')}</span> : <span className="text-muted-foreground">None</span> },
    { id: 'status', header: 'Status', cell: ({ row: { original: a } }) => <div className="space-y-1">
      <StatusBadge status={a.status} label={STATUS_LABEL[a.status]} />
      {a.publication_error && <p className="max-w-40 text-xs text-status-warning" title={a.publication_error}>Publishing failed</p>}
    </div> },
    { id: 'schedule', header: 'Schedule', cell: ({ row: { original: a } }) => <div className="text-xs">
      <div><span className="text-muted-foreground">{a.published_at ? 'Live ' : 'From '}</span>{a.published_at || a.publish_at ? <Timestamp value={a.published_at ?? a.publish_at} /> : '—'}</div>
      <div><span className="text-muted-foreground">Until </span>{a.expires_at ? <Timestamp value={a.expires_at} /> : 'No expiry'}</div>
    </div> },
    { id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row: { original: a } }) => {
      const can = allowedActions(a.status)
      return <div className="flex justify-end gap-0.5">
        {can.edit && <Link href={`/announcements/${a.id}/edit`} className={iconLink} aria-label={`${a.status === 'draft' ? 'Edit' : 'Open'} ${a.title}`} title={a.status === 'draft' ? 'Edit' : 'Open'}><Pencil className="h-4 w-4" /></Link>}
        {can.metrics && <Link href={`/announcements/${a.id}`} className={iconLink} aria-label={`Metrics for ${a.title}`} title="Metrics"><BarChart3 className="h-4 w-4" /></Link>}
        {can.publish && <Button size="sm" variant="ghost" aria-label={`Publish ${a.title}`} title="Publish" onClick={() => setPending({ kind: 'publish', item: a })}><Send className="h-4 w-4" /></Button>}
        {can.unschedule && <Button size="sm" variant="ghost" aria-label={`Unschedule ${a.title}`} title="Unschedule" onClick={() => setPending({ kind: 'unschedule', item: a })}><Undo2 className="h-4 w-4" /></Button>}
        <Button size="sm" variant="ghost" aria-label={`Copy ${a.title}`} title="Make a copy" disabled={copy.isPending} onClick={() => copy.mutate(a)}><Copy className="h-4 w-4" /></Button>
        {can.archive && <Button size="sm" variant="ghost" aria-label={`Archive ${a.title}`} title="Archive" onClick={() => setPending({ kind: 'archive', item: a })}><Archive className="h-4 w-4" /></Button>}
      </div>
    } },
  ]

  const active = [
    status !== 'all' && { key: 'status', label: `Status: ${STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status}`, onRemove: () => setStatus('all') },
    type !== 'all' && { key: 'type', label: `Type: ${TYPE_LABEL[type as keyof typeof TYPE_LABEL] ?? type}`, onRemove: () => setFilter('type', 'all') },
    visibility !== 'all' && { key: 'visibility', label: `Audience: ${VISIBILITY_LABEL[visibility as keyof typeof VISIBILITY_LABEL] ?? visibility}`, onRemove: () => setFilter('visibility', 'all') },
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[]

  const copyText = {
    publish: { title: 'Publish announcement?', confirm: pending?.item.publish_at && new Date(pending.item.publish_at) > new Date() ? 'Schedule' : 'Publish', variant: 'default' as const,
      body: `“${pending?.item.title}” will ${pending?.item.publish_at && new Date(pending.item.publish_at) > new Date() ? 'be scheduled for its publish time' : 'go live now'}.${pending?.item.visibility !== 'public' ? ' The audience is fixed at that moment and they are notified.' : ''}` },
    unschedule: { title: 'Unschedule announcement?', confirm: 'Unschedule', variant: 'default' as const, body: `“${pending?.item.title}” goes back to draft and will not publish until you schedule it again.` },
    archive: { title: 'Archive announcement?', confirm: 'Archive', variant: 'destructive' as const, body: `“${pending?.item.title}” stops appearing everywhere and cannot be edited or republished. Its metrics stay available.` },
  }[pending?.kind ?? 'archive']

  return <div className="space-y-6">
    <PageHeader title="Announcements" description="Promotions and announcements across the website, dashboard and mobile app." icon={Megaphone}
      actions={isSuper ? <Button asChild><Link href="/announcements/new"><Plus className="mr-2 h-4 w-4" />New announcement</Link></Button> : undefined} />
    {truncated && <p role="status" className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">Showing the newest {FETCH_CAP} of {query.data?.total} announcements. Search and filters apply to these.</p>}
    {httpStatus(query.error) === 404 ? <div role="alert" className="rounded-xl border border-status-warning/40 bg-status-warning-surface p-5 text-sm">
      <p className="font-medium">Announcements are not available on this server yet.</p>
      <p className="mt-1 text-muted-foreground">The API answered “endpoint not found” for the announcements routes, so this environment does not have the feature deployed. Try again after the backend release, or point the app at an environment that has it.</p>
      <Button className="mt-3" size="sm" variant="outline" onClick={() => void query.refetch()}>Retry</Button></div>
    : <DataTable data={rows} columns={columns} isLoading={query.isLoading} isFetching={query.isFetching} error={query.error} onRetry={() => void query.refetch()}
      emptyMessage="No announcements match your filters." caption="Announcements"
      pagination={{ pageIndex, pageSize: PAGE_SIZE }} pageCount={pageCount} onPaginationChange={s => setPage(s.pageIndex + 1)}
      toolbar={<FilterBar search={search} onSearchChange={setSearch} searchLabel="Search announcements" placeholder="Title or summary…" onReset={reset} filters={active}>
        {[
          { id: 'status', label: 'Status', value: status, set: setStatus, options: ANNOUNCEMENT_STATUSES.map(v => [v, STATUS_LABEL[v]] as const) },
          { id: 'type', label: 'Type', value: type, set: (v: string) => setFilter('type', v), options: ANNOUNCEMENT_TYPES.map(v => [v, TYPE_LABEL[v]] as const) },
          { id: 'visibility', label: 'Audience', value: visibility, set: (v: string) => setFilter('visibility', v), options: ANNOUNCEMENT_VISIBILITIES.map(v => [v, VISIBILITY_LABEL[v]] as const) },
        ].map(f => <div key={f.id}><label htmlFor={`ann-${f.id}`} className="mb-1.5 block text-xs font-medium">{f.label}</label>
          <select id={`ann-${f.id}`} value={f.value} onChange={e => f.set(e.target.value)} className={selectClass}>
            <option value="all">All</option>{f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></div>)}
      </FilterBar>} />}

    <ConfirmDialog open={!!pending} onOpenChange={open => { if (!open) setPending(null) }} variant={copyText.variant} title={copyText.title} description={copyText.body} confirmLabel={copyText.confirm}
      onConfirm={async () => {
        if (!pending) return
        try {
          if (pending.kind === 'archive') await archiveAnnouncement(pending.item.id)
          else if (pending.kind === 'unschedule') await unscheduleAnnouncement(pending.item.id)
          else await publishAnnouncement(pending.item.id)
          toast.success({ archive: 'Archived', unschedule: 'Back to draft', publish: 'Publishing updated' }[pending.kind])
          void refresh()
        } catch (error) { toast.error(apiErrorMessage(error, 'The action failed.')); throw error }
      }} />
  </div>
}
