'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BellRing, CheckCheck, Eye, Info, MousePointerClick, Pencil, Users } from 'lucide-react'
import { KpiCard } from '@/components/shared/KpiCard'
import { PageHeader } from '@/components/shared/PageHeader'
import { QueryError } from '@/components/shared/QueryError'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Timestamp } from '@/components/shared/Timestamp'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getAnnouncement, getEngagement, getPerformance } from '../api'
import { allowedActions, audienceTargetCount, pct, STATUS_LABEL, TYPE_LABEL, VISIBILITY_LABEL } from '../lib'
import { sanitizeHtml } from '../sanitize'
import type { Announcement, EngagementMetrics } from '../types'
import { PROSE } from './RichTextEditor'

const status = (e: unknown) => (e as { response?: { status?: number } })?.response?.status
const dash = (n: number | null | undefined) => n == null ? '—' : n.toLocaleString()

export default function AnnouncementDetails({ id }: { id: string }) {
  const query = useQuery({ queryKey: ['announcement', id], queryFn: () => getAnnouncement(id), staleTime: 15_000, retry: (n, e) => status(e) !== 404 && n < 2 })
  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-40 w-full" /></div>
  if (status(query.error) === 404) return <div role="alert" className="rounded-xl border bg-card p-6 text-sm"><p className="font-medium">Announcement not found.</p>
    <p className="mt-1 text-muted-foreground">It may have been removed, or this server does not have announcements deployed yet.</p>
    <Button asChild className="mt-3" size="sm" variant="outline"><Link href="/announcements">Back to announcements</Link></Button></div>
  if (query.error || !query.data) return <QueryError error={query.error} retry={() => void query.refetch()} />
  const a = query.data
  const can = allowedActions(a.status)
  return <div className="space-y-6">
    <PageHeader title={a.title} description={a.summary ?? undefined}
      actions={<>
        {a.status === 'draft' && <Button asChild variant="outline"><Link href={`/announcements/${a.id}/edit`}><Pencil className="mr-2 h-4 w-4" />Edit</Link></Button>}
        <Button asChild variant="outline"><Link href="/announcements"><ArrowLeft className="mr-2 h-4 w-4" />Back</Link></Button></>} />
    <dl className="grid gap-4 rounded-xl border bg-card p-5 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div><dt className="text-xs text-muted-foreground">Status</dt><dd className="mt-1"><StatusBadge status={a.status} label={STATUS_LABEL[a.status]} /></dd></div>
      <div><dt className="text-xs text-muted-foreground">Type</dt><dd className="mt-1">{TYPE_LABEL[a.type]}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Audience</dt><dd className="mt-1">{VISIBILITY_LABEL[a.visibility]}{a.organization_name ? ` · ${a.organization_name}` : ''}
        {a.visibility === 'organization_specific' && a.audience && <span className="block text-xs text-muted-foreground">{a.audience.mode === 'all' ? 'Everyone' : `${audienceTargetCount(a.audience)} selected target${audienceTargetCount(a.audience) === 1 ? '' : 's'}`}</span>}</dd></div>
      <div><dt className="text-xs text-muted-foreground">Live</dt><dd className="mt-1 text-xs">{a.published_at ? <Timestamp value={a.published_at} /> : '—'}<span className="block text-muted-foreground">{a.expires_at ? <>until <Timestamp value={a.expires_at} /></> : 'No expiry'}</span></dd></div>
    </dl>
    {a.publication_error && <p role="alert" className="rounded-md border border-status-warning/40 bg-status-warning-surface p-3 text-sm">Last publication attempt failed: {a.publication_error}</p>}
    {a.body_html && <section aria-label="Message" className="rounded-xl border bg-card p-5"><div className={PROSE} dangerouslySetInnerHTML={{ __html: sanitizeHtml(a.body_html) }} /></section>}
    {can.metrics ? (a.visibility === 'public' ? <Performance a={a} /> : <Engagement a={a} />)
      : <p role="status" className="flex items-center gap-2 rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground"><Info className="h-4 w-4" />Metrics appear once the announcement has been published.</p>}
  </div>
}

function NotLive() { return <p role="status" className="flex items-center gap-2 rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground"><Info className="h-4 w-4" />Metrics appear once the announcement has been published.</p> }

function Engagement({ a }: { a: Announcement }) {
  const q = useQuery({ queryKey: ['announcement-engagement', a.id], queryFn: () => getEngagement(a.id), staleTime: 30_000, retry: (n, e) => status(e) !== 409 && status(e) !== 422 && n < 2 })
  if (status(q.error) === 409) return <NotLive />
  if (q.error) return <QueryError error={q.error} retry={() => void q.refetch()} label="engagement metrics" />
  const m = q.data
  const loading = q.isLoading
  const ack = a.requires_acknowledgement
  return <section aria-label="Engagement" className="space-y-4">
    <h2 className="text-base font-semibold">Engagement</h2>
    {m && !m.snapshot_available && <p role="status" className="flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0" />This was published before recipients were recorded, so read and delivery counts are not available.</p>}
    {m?.snapshot_available && m.recipient_snapshot_at && <p className="text-xs text-muted-foreground">Counts cover the people in the audience when it was published (<Timestamp value={m.recipient_snapshot_at} />). People added later can read it but are not counted.</p>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <KpiCard label="Intended recipients" value={dash(m?.intended_recipient_count)} icon={Users} isLoading={loading} />
      <KpiCard label={`Read${pct(m?.read_count ?? null, m?.intended_recipient_count ?? null) != null ? ` (${pct(m?.read_count ?? null, m?.intended_recipient_count ?? null)}%)` : ''}`} value={dash(m?.read_count)} icon={Eye} isLoading={loading} />
      <KpiCard label="Unread" value={dash(m?.unread_count)} icon={Eye} isLoading={loading} />
      {ack ? <KpiCard label={`Acknowledged${pct(m?.acknowledgement_count ?? null, m?.intended_recipient_count ?? null) != null ? ` (${pct(m?.acknowledgement_count ?? null, m?.intended_recipient_count ?? null)}%)` : ''}`} value={dash(m?.acknowledgement_count)} icon={CheckCheck} isLoading={loading} />
        : <KpiCard label="Acknowledgement" value="Not required" icon={CheckCheck} isLoading={loading} />}
    </div>
    {ack && m && <p className="text-sm text-muted-foreground">Outstanding acknowledgements: <strong className="text-foreground">{dash(m.outstanding_acknowledgement_count)}</strong></p>}
    {m && <Delivery m={m} />}
  </section>
}

function Delivery({ m }: { m: EngagementMetrics }) {
  const rows: [string, string, number | null][] = [
    ['In-app', 'Reached (people)', m.in_app_delivered_recipient_count], ['In-app', 'Attempts', m.in_app_attempt_count], ['In-app', 'Failed', m.in_app_failed_attempt_count], ['In-app', 'Pending', m.in_app_pending_attempt_count], ['In-app', 'Skipped', m.in_app_skipped_attempt_count],
    ['Push', 'Accepted (people)', m.push_accepted_recipient_count], ['Push', 'Attempts', m.push_attempt_count], ['Push', 'Failed', m.push_failed_attempt_count], ['Push', 'Token expired', m.push_token_expired_count], ['Push', 'Pending', m.push_pending_attempt_count], ['Push', 'Skipped', m.push_skipped_attempt_count],
  ]
  return <div className="rounded-xl border bg-card p-5"><h3 className="flex items-center gap-2 text-sm font-semibold"><BellRing className="h-4 w-4" />Notification delivery</h3>
    <div className="mt-3 grid gap-6 sm:grid-cols-2">
      {(['In-app', 'Push'] as const).map(ch => <table key={ch} className="w-full text-sm"><caption className="mb-1 text-left text-xs font-medium text-muted-foreground">{ch}</caption>
        <tbody>{rows.filter(r => r[0] === ch).map(([, label, v]) => <tr key={label} className="border-t"><th scope="row" className="py-1.5 text-left font-normal text-muted-foreground">{label}</th><td className="py-1.5 text-right tabular-nums">{dash(v)}</td></tr>)}</tbody></table>)}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">Push “accepted” means the push service took it. It does not prove a device displayed it. People without a registered device have no push attempt. Blank means not recorded.</p></div>
}

function Performance({ a }: { a: Announcement }) {
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [range, setRange] = useState<{ from?: string; to?: string }>({})
  const invalid = !!from && !!to && from > to
  const q = useQuery({ queryKey: ['announcement-performance', a.id, range], queryFn: () => getPerformance(a.id, range), staleTime: 30_000, retry: (n, e) => status(e) !== 409 && status(e) !== 422 && n < 2 })
  if (status(q.error) === 409) return <NotLive />
  const m = q.data
  const ctr = m && m.impressions > 0 ? `${((m.cta_clicks / m.impressions) * 100).toFixed(1)}%` : '—'
  return <section aria-label="Performance" className="space-y-4">
    <div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-base font-semibold">Performance</h2>
      <form className="flex flex-wrap items-end gap-2" onSubmit={e => { e.preventDefault(); if (!invalid) setRange({ from: from || undefined, to: to || undefined }) }}>
        <div><label htmlFor="perf-from" className="mb-1 block text-xs font-medium">From</label><Input id="perf-from" type="date" value={from} max={to || undefined} onChange={e => setFrom(e.target.value)} className="w-40" /></div>
        <div><label htmlFor="perf-to" className="mb-1 block text-xs font-medium">To</label><Input id="perf-to" type="date" value={to} min={from || undefined} onChange={e => setTo(e.target.value)} className="w-40" /></div>
        <Button type="submit" size="sm" disabled={invalid}>Apply</Button>
        {(range.from || range.to) && <Button type="button" size="sm" variant="ghost" onClick={() => { setFrom(''); setTo(''); setRange({}) }}>All time</Button>}
      </form></div>
    {invalid && <p role="alert" className="text-xs text-status-error">The start date must be on or before the end date.</p>}
    {q.error ? <QueryError error={q.error} retry={() => void q.refetch()} label="performance metrics" /> : <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard label="Impressions" value={dash(m?.impressions)} icon={Eye} isLoading={q.isLoading} />
        <KpiCard label="Detail views" value={dash(m?.detail_views)} icon={Info} isLoading={q.isLoading} />
        <KpiCard label={`Button clicks${ctr !== '—' ? ` (${ctr} of impressions)` : ''}`} value={dash(m?.cta_clicks)} icon={MousePointerClick} isLoading={q.isLoading} />
        <KpiCard label="Unique reach" value={m ? (m.unique_reach == null ? 'Not measurable' : m.unique_reach.toLocaleString()) : undefined} icon={Users} isLoading={q.isLoading} />
      </div>
      <p className="text-xs text-muted-foreground">{range.from || range.to ? `Showing ${range.from ?? 'the start'} to ${range.to ?? 'today'} (UTC dates, inclusive).` : 'Showing all recorded history.'} Reported by visitors’ browsers, so counts can include automated traffic. Unique reach only counts visitors who sent an anonymous ID{m ? ` (${m.identified_impressions.toLocaleString()} of ${m.impressions.toLocaleString()} impressions did)` : ''}.</p></>}
  </section>
}
