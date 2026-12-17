'use client'

import { useQuery } from '@tanstack/react-query'
import { QueryError } from '@/components/shared/QueryError'
import { Skeleton } from '@/components/ui/skeleton'
import { getAnnouncement } from '../api'
import AnnouncementForm from './AnnouncementForm'

export default function EditAnnouncement({ id }: { id: string }) {
  const query = useQuery({ queryKey: ['announcement', id], queryFn: () => getAnnouncement(id), staleTime: 0, refetchOnWindowFocus: false })
  if (query.isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-96 w-full" /></div>
  if (query.error || !query.data) return <QueryError error={query.error} retry={() => void query.refetch()} />
  return <AnnouncementForm key={query.data.id} initial={query.data} />
}
