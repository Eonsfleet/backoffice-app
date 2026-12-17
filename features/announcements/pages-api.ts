import { api } from '@/lib/api/client'
import { normalizePaginated } from '@/lib/api/utils'

/**
 * Information pages an announcement CTA can lead to. The backend may already have page
 * management (to confirm with EA-97); until then this is the assumed contract.
 */
export interface InfoPage { id: string; title: string; slug: string; status: 'draft' | 'published'; url: string | null }
export interface NewPageInput { title: string; slug: string; body: string; status: 'draft' | 'published' }

const str = (v: unknown) => (typeof v === 'string' && v ? v : null)

export function normalizePage(raw: unknown): InfoPage {
  const r = raw as Record<string, unknown>
  const s = (r?.attributes ? { id: r.id, ...(r.attributes as object) } : r ?? {}) as Record<string, unknown>
  const slug = str(s.slug) ?? ''
  return { id: String(s.id ?? ''), title: str(s.title) ?? 'Untitled page', slug, status: s.status === 'published' ? 'published' : 'draft', url: str(s.url) ?? (slug ? `/${slug}` : null) }
}

export async function searchPages(q: string): Promise<InfoPage[]> {
  const { data } = await api.get('/admin/pages', { params: { q: q || undefined, per_page: 20 } })
  return normalizePaginated<unknown>(data).data.map(normalizePage)
}

export async function createPage(input: NewPageInput): Promise<InfoPage> {
  const { data } = await api.post('/admin/pages', input)
  return normalizePage((data as { data?: unknown })?.data ?? data)
}
