'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { QueryError } from '@/components/shared/QueryError'
import { Skeleton } from '@/components/ui/skeleton'
import { getAnnouncement } from '../api'
import AnnouncementForm from './AnnouncementForm'

const httpStatus = (e: unknown) => (e as { response?: { status?: number } } | null)?.response?.status

export default function EditAnnouncement({ id }: { id: string }) {
  const query = useQuery({ queryKey: ['announcement', id], queryFn: () => getAnnouncement(id), staleTime: 0, refetchOnWindowFocus: false, retry: (n, e) => httpStatus(e) !== 404 && n < 2 })
  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-96 w-full" /></div>
  if (httpStatus(query.error) === 404) return <div role="alert" className="rounded-xl border bg-card p-6 text-sm"><p className="font-medium">Announcement not found.</p>
    <p className="mt-1 text-muted-foreground">It may have been removed, or this server does not have announcements deployed yet.</p>
    <Button asChild className="mt-3" size="sm" variant="outline"><Link href="/announcements">Back to announcements</Link></Button></div>
  if (query.error || !query.data) return <QueryError error={query.error} retry={() => void query.refetch()} />
  return <AnnouncementForm key={query.data.id} initial={query.data} />
}
