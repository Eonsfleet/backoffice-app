'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { BulkRecordsTable } from '@/components/shared/BulkRecordsTable'
import { PageHeader } from '@/components/shared/PageHeader'
import { Timestamp } from '@/components/shared/Timestamp'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { useUrlListState } from '@/hooks/useUrlListState'
import { listDeletedDevices, permanentlyDeleteDevices, restoreDeletedDevices } from '@/features/devices/api'
import type { Device } from '@/types/api'

const columns: ColumnDef<Device, unknown>[] = [
  { id: 'device', header: 'Device', cell: ({ row }) => <div><p className="font-mono text-sm font-medium">{row.original.device_id}</p><p className="text-xs text-muted-foreground">{row.original.phone_number ?? '—'}</p></div> },
  { id: 'hardware', header: 'Hardware', cell: ({ row }) => row.original.hardware?.name ?? '—' },
  { id: 'organization', header: 'Organization', cell: ({ row }) => row.original.organization?.name ?? 'Unassigned' },
  { accessorKey: 'deleted_at', header: 'Deleted', cell: ({ row }) => <Timestamp value={row.original.deleted_at} /> },
]

export default function DeletedDevicesPage() {
  const { search, page, setSearch, setPage } = useUrlListState()
  const q = useDebounce(search, 300)
  const query = useQuery({ queryKey: ['deleted-devices', { q, page }], queryFn: () => listDeletedDevices({ q: q || undefined, page, per_page: 15 }), staleTime: 30_000 })
  return <div className="space-y-6">
    <PageHeader title="Deleted devices" description="Review soft-deleted devices, restore them, or permanently remove them." icon={Trash2} actions={<Button variant="outline" asChild><Link href="/devices"><ArrowLeft className="mr-2 h-4 w-4" />Devices</Link></Button>} />
    <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Restoring a device returns it to its organization. It fails if another live device in that organization now uses the same phone number. Permanent deletion cannot be undone.</p>
    <BulkRecordsTable data={query.data?.data ?? []} columns={columns} selectionScope={JSON.stringify({ q, page })} invalidateKeys={['devices', 'deleted-devices', 'device-metrics', 'vehicles']} actions={[
      { label: 'Restore selected devices', description: 'Restore the selected devices to their organizations.', run: restoreDeletedDevices, variant: 'default' },
      { label: 'Permanently delete selected devices', description: 'Permanently remove the selected deleted devices. This cannot be undone. If a record conflicts with existing data, the entire request will fail.', run: permanentlyDeleteDevices },
    ]} isLoading={query.isLoading} isFetching={query.isFetching} error={query.error} onRetry={() => void query.refetch()} emptyMessage="No deleted devices match your search." caption="Deleted devices" toolbar={<Input aria-label="Search deleted devices" placeholder="Search deleted devices by IMEI or phone number..." value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} className="max-w-md" />} pagination={{ pageIndex: page - 1, pageSize: 15 }} pageCount={query.data?.meta.last_page ?? 1} onPaginationChange={state => setPage(state.pageIndex + 1)} />
  </div>
}
