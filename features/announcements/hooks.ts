'use client'

import { useAuthStore } from '@/stores/auth.store'

/** The announcement endpoints are platform super-admin only (`/v1/admin/announcements`). */
export function useIsSuperAdmin() {
  return useAuthStore(s => s.user?.role === 'super_admin')
}
