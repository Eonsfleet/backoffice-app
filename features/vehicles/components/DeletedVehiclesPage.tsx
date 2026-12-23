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
import { listDeletedVehicles, permanentlyDeleteVehicles, restoreDeletedVehicles } from '@/features/vehicles/api'
import type { Vehicle } from '@/types/api'

const columns: ColumnDef<Vehicle, unknown>[] = [
  { id: 'vehicle', header: 'Vehicle', cell: ({ row }) => <div><p className="font-medium">{row.original.plate_number}</p><p className="text-xs text-muted-foreground">{[row.original.make, row.original.model].filter(Boolean).join(' ') || '—'}</p></div> },
  { id: 'device', header: 'Tracker', cell: ({ row }) => <span className="font-mono text-sm">{row.original.device_id ?? '—'}</span> },
  { id: 'organization', header: 'Organization', cell: ({ row }) => row.original.organization?.name ?? 'Unavailable' },
  { accessorKey: 'deleted_at', header: 'Deleted', cell: ({ row }) => <Timestamp value={row.original.deleted_at} /> },
]

export default function DeletedVehiclesPage() {
  const { search, page, setSearch, setPage } = useUrlListState()
  const q = useDebounce(search, 300)
  const query = useQuery({ queryKey: ['deleted-vehicles', { q, page }], queryFn: () => listDeletedVehicles({ q: q || undefined, page, per_page: 15 }), staleTime: 30_000 })
  return <div className="space-y-6">
    <PageHeader title="Deleted vehicles" description="Review soft-deleted vehicles, restore them, or permanently remove them." icon={Trash2} actions={<Button variant="outline" asChild><Link href="/vehicles"><ArrowLeft className="mr-2 h-4 w-4" />Vehicles</Link></Button>} />
    <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">Restoring a vehicle takes billing capacity again, like adding a new vehicle, and fails if the organization has no capacity left. Permanent deletion cannot be undone.</p>
    <BulkRecordsTable data={query.data?.data ?? []} columns={columns} selectionScope={JSON.stringify({ q, page })} invalidateKeys={['vehicles', 'deleted-vehicles', 'vehicle-metrics', 'organizations', 'subscribers']} actions={[
      { label: 'Restore selected vehicles', description: 'Restore the selected vehicles and re-allocate their billing capacity. If capacity is unavailable, the entire request will fail.', run: restoreDeletedVehicles, variant: 'default' },
      { label: 'Permanently delete selected vehicles', description: 'Permanently remove the selected deleted vehicles. This cannot be undone. If a record conflicts with existing data, the entire request will fail.', run: permanentlyDeleteVehicles },
    ]} isLoading={query.isLoading} isFetching={query.isFetching} error={query.error} onRetry={() => void query.refetch()} emptyMessage="No deleted vehicles match your search." caption="Deleted vehicles" toolbar={<Input aria-label="Search deleted vehicles" placeholder="Search deleted vehicles by plate, make or model..." value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} className="max-w-md" />} pagination={{ pageIndex: page - 1, pageSize: 15 }} pageCount={query.data?.meta.last_page ?? 1} onPaginationChange={state => setPage(state.pageIndex + 1)} />
  </div>
}
