import AnnouncementDetails from '@/features/announcements/components/AnnouncementDetails'

export default async function AnnouncementDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <AnnouncementDetails id={id} />
}
