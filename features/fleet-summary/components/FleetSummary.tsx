'use client'

import { useState } from 'react'
import Link from 'next/link'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { Download, Gauge, Truck, Wifi, WifiOff } from 'lucide-react'
import { toast } from 'sonner'
import { exportFleetSummary, FLEET_SORTS, getFleetSummary, type FleetFilters, type FleetRow, type FleetSort } from '@/features/fleet-summary/api'
import { PageHeader } from '@/components/shared/PageHeader'
import { DataTable } from '@/components/shared/DataTable'
import { KpiCard } from '@/components/shared/KpiCard'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Timestamp } from '@/components/shared/Timestamp'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDebounce } from '@/hooks/useDebounce'
import { useUrlListState } from '@/hooks/useUrlListState'

const PER_PAGE = 25
const STATUSES = ['all', 'active', 'inactive', 'suspended', 'expired']

/** The API reads dates in Lagos time, whatever the browser's timezone. */
const lagosToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date())

const percent = (value: number | null | undefined) => (value == null ? '—' : `${value}%`)

function count(id: string, header: string, value: (row: FleetRow) => number): ColumnDef<FleetRow, unknown> {
  return { id, header, accessorFn: value, enableSorting: false, cell: ({ row }) => value(row.original).toLocaleString() }
}

const columns: ColumnDef<FleetRow, unknown>[] = [
  {
    id: 'organization', header: 'Organization', enableSorting: false,
    cell: ({ row: { original: { organization } } }) => (
      <div>
        <Link className="font-medium text-primary hover:underline" href={`/organizations/${organization.identifier}`}>{organization.name}</Link>
        {organization.is_sandbox && <span className="ml-2 text-xs text-muted-foreground">Sandbox</span>}
      </div>
    ),
  },
  { id: 'status', header: 'Account status', enableSorting: false, cell: ({ row }) => row.original.organization.status ? <StatusBadge status={row.original.organization.status} /> : '—' },
  count('total_assets', 'Total assets', r => r.total_assets),
  count('online', 'Online', r => r.online),
  count('offline', 'Offline', r => r.offline),
  { id: 'offline_percentage', header: 'Offline %', enableSorting: false, accessorFn: r => r.offline_percentage ?? -1, cell: ({ row }) => percent(row.original.offline_percentage) },
  count('signal_lost', 'Signal lost', r => r.connectivity.signal_lost),
  count('long_offline', 'Long offline', r => r.connectivity.offline),
  count('dormant', 'Dormant', r => r.connectivity.dormant),
  count('not_connected', 'Never connected', r => r.connectivity.not_connected),
  count('without_tracker', 'No tracker', r => r.without_tracker),
]

export function FleetSummary() {
  const list = useUrlListState()
  const [exporting, setExporting] = useState(false)
  const search = useDebounce(list.search, 300)

  const today = lagosToday()
  const rawDate = list.getFilter('date', '')
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate < today ? rawDate : ''
  const rawSort = list.getFilter('sort', 'offline_percentage')
  const sort: FleetSort = rawSort in FLEET_SORTS ? (rawSort as FleetSort) : 'offline_percentage'
  const sandbox = list.getFilter('sandbox', '') === '1'

  const filters: FleetFilters = {
    search: search || undefined,
    status: list.status === 'all' ? undefined : list.status,
    date: date || undefined,
    include_sandbox: sandbox ? 1 : undefined,
    sort,
    direction: sort === 'name' ? 'asc' : 'desc',
  }

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['fleet-summary', filters, list.page],
    queryFn: () => getFleetSummary({ ...filters, page: list.page, per_page: PER_PAGE }),
    placeholderData: keepPreviousData,
    staleTime: 30000,
  })

  const missingSnapshot = data?.source === 'snapshot' && data.captured_at === null

  async function download() {
    setExporting(true)
    try {
      await exportFleetSummary(filters)
    } catch {
      toast.error('Could not export the fleet summary. Try again.')
    } finally {
      setExporting(false)
    }
  }

  const totals = data?.totals
  const kpis = [
    { label: 'Total assets', value: totals?.total_assets, icon: Truck },
    { label: 'Online', value: totals?.online, icon: Wifi },
    { label: 'Offline', value: totals?.offline, icon: WifiOff },
    { label: 'Offline %', value: percent(totals?.offline_percentage), icon: Gauge },
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title="Fleet summary"
        description="Assets and tracker connectivity for each organization."
        icon={Truck}
        actions={<Button variant="outline" size="sm" disabled={exporting || missingSnapshot} onClick={() => void download()}><Download className="mr-2 h-4 w-4" />{exporting ? 'Exporting…' : 'Export CSV'}</Button>}
      />

      {!error && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{kpis.map(k => <KpiCard key={k.label} {...k} isLoading={isLoading} />)}</div>}

      {data && (
        <p role="status" className="text-sm text-muted-foreground">
          {data.source === 'live' && <>Live figures as at <Timestamp value={data.captured_at} />. </>}
          {data.source === 'snapshot' && !missingSnapshot && <>Saved snapshot for {data.date}, taken <Timestamp value={data.captured_at} />. </>}
          {missingSnapshot && <>No snapshot was saved for {data.date}. </>}
          Online includes delayed trackers. Signal lost counts as offline. Offline % covers vehicles with a tracker.
        </p>
      )}

      <DataTable
        data={data?.organizations ?? []}
        columns={columns}
        caption="Fleet summary by organization"
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        emptyMessage={missingSnapshot ? 'There are no figures for this day.' : 'No organizations match your filters.'}
        toolbar={
          <div className="flex flex-wrap items-center gap-3">
            <Input aria-label="Search organizations" placeholder="Search organizations..." className="max-w-xs" value={list.search} onChange={e => list.setSearch(e.target.value)} />
            <select aria-label="Filter account status" className="h-9 rounded-md border bg-card px-3 text-sm" value={list.status} onChange={e => list.setStatus(e.target.value)}>
              {STATUSES.map(s => <option value={s} key={s}>{s === 'all' ? 'All account statuses' : s.charAt(0).toUpperCase() + s.slice(1)}</option>)}
            </select>
            <select aria-label="Sort by" className="h-9 rounded-md border bg-card px-3 text-sm" value={sort} onChange={e => list.setFilter('sort', e.target.value)}>
              {Object.entries(FLEET_SORTS).map(([value, label]) => <option value={value} key={value}>Sort: {label}</option>)}
            </select>
            <Input type="date" aria-label="Snapshot date (empty for live figures)" className="w-auto" max={today} value={date || today} onChange={e => list.update({ date: e.target.value && e.target.value < today ? e.target.value : null, page: 1 })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={sandbox} onChange={e => list.update({ sandbox: e.target.checked ? '1' : null, page: 1 })} />Include sandbox</label>
          </div>
        }
        pagination={{ pageIndex: list.page - 1, pageSize: PER_PAGE }}
        pageCount={data?.meta.last_page ?? 1}
        onPaginationChange={p => list.setPage(p.pageIndex + 1)}
      />
    </div>
  )
}
