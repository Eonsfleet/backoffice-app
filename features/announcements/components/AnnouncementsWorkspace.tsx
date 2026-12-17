'use client'

import { useState } from 'react'
import Link from 'next/link'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { toast } from 'sonner'
import { Archive, Copy, Megaphone, Plus, Send } from 'lucide-react'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable } from '@/components/shared/DataTable'
import { FilterBar } from '@/components/shared/FilterBar'
import { PageHeader } from '@/components/shared/PageHeader'
import { PermissionGate } from '@/components/shared/PermissionGate'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Timestamp } from '@/components/shared/Timestamp'
import { Button } from '@/components/ui/button'
import { useDebounce } from '@/hooks/useDebounce'
import { usePermission } from '@/hooks/usePermission'
import { useUrlListState } from '@/hooks/useUrlListState'
import { archiveAnnouncement, duplicateAnnouncement, listAnnouncements, publishAnnouncement } from '../api'
import { allowedActions, excerpt, PLACEMENT_LABEL, STATUS_LABEL, TYPE_LABEL, VISIBILITY_LABEL } from '../lib'
import { ANNOUNCEMENT_STATUSES, ANNOUNCEMENT_TYPES, ANNOUNCEMENT_VISIBILITIES, type Announcement } from '../types'

const PAGE_SIZE = 15
const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm sm:w-48'

type Pending = { kind: 'publish' | 'archive'; item: Announcement } | null

export default function AnnouncementsWorkspace() {
  const { search, page, getFilter, setFilter, setSearch, setStatus, status, setPage, reset } = useUrlListState()
  const q = useDebounce(search, 300)
  const type = getFilter('type')
  const visibility = getFilter('visibility')
  const canManage = usePermission('admin.announcements.manage')
  const canPublish = usePermission('admin.announcements.publish')
  const client = useQueryClient()
  const [pending, setPending] = useState<Pending>(null)

  const filters = { page, per_page: PAGE_SIZE, q, status, type, visibility }
  const query = useQuery({ queryKey: ['announcements', filters], queryFn: () => listAnnouncements(filters), placeholderData: keepPreviousData, staleTime: 15_000 })
  const refresh = () => client.invalidateQueries({ queryKey: ['announcements'] })

  const duplicate = useMutation({
    mutationFn: (item: Announcement) => duplicateAnnouncement(item.id),
    onSuccess: () => { toast.success('Duplicated as a draft'); void refresh() },
    onError: () => toast.error('Could not duplicate the announcement.'),
  })

  const columns: ColumnDef<Announcement, unknown>[] = [
    { id: 'title', header: 'Announcement', cell: ({ row: { original: a } }) => <div className="max-w-xs">
      <p className="font-medium">{a.title}</p>
      <p className="line-clamp-1 text-xs text-muted-foreground">{a.summary ?? excerpt(a.body, 90)}</p>
    </div> },
    { id: 'audience', header: 'Type & audience', cell: ({ row: { original: a } }) => <div>
      <p>{TYPE_LABEL[a.type]}</p>
      <p className="text-xs text-muted-foreground">{VISIBILITY_LABEL[a.visibility]}{a.organisation_name ? ` · ${a.organisation_name}` : ''}</p>
    </div> },
    { id: 'placements', header: 'Placements', cell: ({ row: { original: a } }) => a.placements.length
      ? <span className="line-clamp-2 max-w-40 text-sm">{a.placements.map(p => PLACEMENT_LABEL[p.placement]).join(', ')}</span>
      : <span className="text-muted-foreground">None</span> },
    { id: 'status', header: 'Status', cell: ({ row }) => <StatusBadge status={row.original.status} label={STATUS_LABEL[row.original.status]} /> },
    { id: 'schedule', header: 'Schedule', cell: ({ row: { original: a } }) => <div className="text-xs">
      <div><span className="text-muted-foreground">From </span>{a.publish_at ? <Timestamp value={a.publish_at} /> : '—'}</div>
      <div><span className="text-muted-foreground">Until </span>{a.expires_at ? <Timestamp value={a.expires_at} /> : 'No expiry'}</div>
    </div> },
    { id: 'actions', header: () => <span className="sr-only">Actions</span>, cell: ({ row: { original: a } }) => {
      const can = allowedActions(a.status)
      return <div className="flex justify-end gap-1">
        {canPublish && can.publish && <Button size="sm" variant="ghost" aria-label={`Publish ${a.title}`} onClick={() => setPending({ kind: 'publish', item: a })}><Send className="h-4 w-4" /></Button>}
        {canManage && <Button size="sm" variant="ghost" aria-label={`Duplicate ${a.title}`} disabled={duplicate.isPending} onClick={() => duplicate.mutate(a)}><Copy className="h-4 w-4" /></Button>}
        {canManage && can.archive && <Button size="sm" variant="ghost" aria-label={`Archive ${a.title}`} onClick={() => setPending({ kind: 'archive', item: a })}><Archive className="h-4 w-4" /></Button>}
      </div>
    } },
  ]

  const meta = query.data?.meta
  const pageCount = Math.max(1, meta?.last_page ?? 1)
  const active = [
    status !== 'all' && { key: 'status', label: `Status: ${STATUS_LABEL[status as keyof typeof STATUS_LABEL] ?? status}`, onRemove: () => setStatus('all') },
    type !== 'all' && { key: 'type', label: `Type: ${TYPE_LABEL[type as keyof typeof TYPE_LABEL] ?? type}`, onRemove: () => setFilter('type', 'all') },
    visibility !== 'all' && { key: 'visibility', label: `Audience: ${VISIBILITY_LABEL[visibility as keyof typeof VISIBILITY_LABEL] ?? visibility}`, onRemove: () => setFilter('visibility', 'all') },
  ].filter(Boolean) as { key: string; label: string; onRemove: () => void }[]

  return <div className="space-y-6">
    <PageHeader title="Announcements" description="Promotions and announcements across the website, dashboard and mobile app." icon={Megaphone}
      actions={<PermissionGate permission="admin.announcements.manage">
        <Button asChild><Link href="/announcements/new"><Plus className="mr-2 h-4 w-4" />New announcement</Link></Button>
      </PermissionGate>} />
    <DataTable data={query.data?.data ?? []} columns={columns} isLoading={query.isLoading} isFetching={query.isFetching} error={query.error} onRetry={() => void query.refetch()}
      emptyMessage="No announcements match your filters." caption="Announcements"
      pagination={{ pageIndex: Math.min(page, pageCount) - 1, pageSize: PAGE_SIZE }} pageCount={pageCount} onPaginationChange={s => setPage(s.pageIndex + 1)}
      toolbar={<FilterBar search={search} onSearchChange={setSearch} searchLabel="Search announcements" placeholder="Title or summary…" onReset={reset} filters={active}>
        {[
          { id: 'status', label: 'Status', value: status, set: setStatus, options: ANNOUNCEMENT_STATUSES.map(v => [v, STATUS_LABEL[v]] as const) },
          { id: 'type', label: 'Type', value: type, set: (v: string) => setFilter('type', v), options: ANNOUNCEMENT_TYPES.map(v => [v, TYPE_LABEL[v]] as const) },
          { id: 'visibility', label: 'Audience', value: visibility, set: (v: string) => setFilter('visibility', v), options: ANNOUNCEMENT_VISIBILITIES.map(v => [v, VISIBILITY_LABEL[v]] as const) },
        ].map(f => <div key={f.id}><label htmlFor={`ann-${f.id}`} className="mb-1.5 block text-xs font-medium">{f.label}</label>
          <select id={`ann-${f.id}`} value={f.value} onChange={e => f.set(e.target.value)} className={selectClass}>
            <option value="all">All</option>{f.options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></div>)}
      </FilterBar>} />

    <ConfirmDialog open={!!pending} onOpenChange={open => { if (!open) setPending(null) }}
      variant={pending?.kind === 'archive' ? 'destructive' : 'default'}
      title={pending?.kind === 'archive' ? 'Archive announcement?' : 'Publish announcement?'}
      description={pending?.kind === 'archive'
        ? `"${pending?.item.title}" will stop appearing everywhere. It stays available for reporting.`
        : `"${pending?.item.title}" will go live${pending?.item.publish_at ? ' at its scheduled time' : ' now'}.`}
      confirmLabel={pending?.kind === 'archive' ? 'Archive' : pending?.item.publish_at ? 'Schedule' : 'Publish'}
      onConfirm={async () => {
        if (!pending) return
        try {
          if (pending.kind === 'archive') await archiveAnnouncement(pending.item.id)
          else await publishAnnouncement(pending.item.id, pending.item.publish_at)
          toast.success(pending.kind === 'archive' ? 'Archived' : 'Publishing updated')
          void refresh()
        } catch (error) { toast.error('The action failed.'); throw error }
      }} />
  </div>
}
