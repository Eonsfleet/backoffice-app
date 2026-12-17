import EditAnnouncement from '@/features/announcements/components/EditAnnouncement'

export default async function EditAnnouncementPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <EditAnnouncement id={id} />
}
