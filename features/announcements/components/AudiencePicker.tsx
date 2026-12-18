'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { useDebounce } from '@/hooks/useDebounce'
import { listOrganizations } from '@/features/organizations/api'
import { listRoles } from '@/features/roles/api'
import { listUsers } from '@/features/users/api'
import type { AnnouncementAudience } from '../types'

const EMPTY: AnnouncementAudience = { mode: 'all', role_ids: [], user_ids: [], cluster_ids: [] }
export const newAudience = (mode: AnnouncementAudience['mode']): AnnouncementAudience => ({ ...EMPTY, mode })

interface Props {
  organizationId: string | number | null
  organizationName: string | null
  audience: AnnouncementAudience | null
  onOrganization: (id: string | number | null, name: string | null) => void
  onAudience: (a: AnnouncementAudience | null) => void
  /** Known names for already-selected user ids (so chips read well after a reload). */
  error?: string
}

export function AudiencePicker({ organizationId, organizationName, audience, onOrganization, onAudience, error }: Props) {
  const [orgQ, setOrgQ] = useState('')
  const [userQ, setUserQ] = useState('')
  const [names, setNames] = useState<Record<number, string>>({})
  const dOrg = useDebounce(orgQ, 300)
  const dUser = useDebounce(userQ, 300)
  const orgId = organizationId == null ? null : String(organizationId)

  const orgs = useQuery({ queryKey: ['announcement-orgs', dOrg], queryFn: () => listOrganizations({ q: dOrg, per_page: 20 }), staleTime: 30_000 })
  const roles = useQuery({ queryKey: ['announcement-client-roles'], queryFn: () => listRoles('client'), staleTime: 5 * 60_000 })
  const users = useQuery({ queryKey: ['announcement-users', orgId, dUser], queryFn: () => listUsers({ organization_id: orgId!, q: dUser, per_page: 20 }), enabled: !!orgId && audience?.mode === 'selected', staleTime: 30_000 })

  const orgOptions = (orgs.data?.data ?? []).map(o => ({ value: String(o.id), label: o.name }))
  if (orgId && !orgOptions.some(o => o.value === orgId)) orgOptions.unshift({ value: orgId, label: organizationName ?? `Organization ${orgId}` })
  const userOptions = (users.data?.data ?? []).filter(u => !audience?.user_ids.includes(Number(u.id))).map(u => ({ value: String(u.id), label: `${u.name || 'Unnamed'}${u.email ? ` · ${u.email}` : ''}` }))

  const set = (patch: Partial<AnnouncementAudience>) => onAudience({ ...(audience ?? EMPTY), ...patch })
  const toggleRole = (id: number, on: boolean) => set({ role_ids: on ? [...(audience?.role_ids ?? []), id] : (audience?.role_ids ?? []).filter(r => r !== id) })

  return <div className="space-y-4">
    <div><span className="mb-1.5 block text-xs font-medium">Organization</span>
      <SearchableSelect options={orgOptions} value={orgId ?? undefined} onSearch={setOrgQ} isLoading={orgs.isFetching} placeholder="Select an organization" searchPlaceholder="Search organizations…"
        onValueChange={v => { const o = orgOptions.find(x => x.value === v); onOrganization(v, o?.label ?? null); if (audience && String(organizationId) !== v) onAudience({ ...audience, user_ids: [], cluster_ids: [] }) }} />
      <p className="mt-1 text-xs text-muted-foreground">Only people in this organization can see the announcement.</p></div>

    {orgId && <fieldset><legend className="mb-1.5 text-xs font-medium">Who in the organization</legend>
      <div role="radiogroup" className="flex flex-wrap gap-2">
        {([['all', 'Everyone'], ['selected', 'Selected roles or people']] as const).map(([mode, text]) =>
          <button key={mode} type="button" role="radio" aria-checked={audience?.mode === mode} onClick={() => onAudience(audience?.mode === mode ? audience : newAudience(mode))}
            className={`rounded-md border px-3 py-1.5 text-sm ${audience?.mode === mode ? 'border-primary bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-muted'}`}>{text}</button>)}
      </div>
      {!audience && <p className="mt-1 text-xs text-muted-foreground">Nothing is selected, so nobody would see it. Choose one.</p>}
    </fieldset>}

    {orgId && audience?.mode === 'selected' && <>
      <fieldset><legend className="mb-1.5 text-xs font-medium">Roles</legend>
        {roles.isLoading ? <div className="h-6 w-48 animate-pulse rounded bg-muted" /> : roles.isError ? <p className="text-xs text-status-error">Could not load roles.</p>
          : <div className="flex flex-wrap gap-x-5 gap-y-2">{(roles.data ?? []).map(r => <label key={r.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={audience.role_ids.includes(Number(r.id))} onChange={e => toggleRole(Number(r.id), e.target.checked)} />{r.name.replace(/_/g, ' ')}</label>)}
            {!roles.data?.length && <p className="text-xs text-muted-foreground">No roles available.</p>}</div>}</fieldset>

      <div><span className="mb-1.5 block text-xs font-medium">Specific people</span>
        <SearchableSelect options={userOptions} value={undefined} onSearch={setUserQ} isLoading={users.isFetching} placeholder="Add a person" searchPlaceholder="Search by name or email…"
          onValueChange={v => { const u = users.data?.data.find(x => String(x.id) === v); if (u) setNames(n => ({ ...n, [Number(u.id)]: u.name || u.email || `User ${u.id}` })); set({ user_ids: [...audience.user_ids, Number(v)] }) }} />
        {audience.user_ids.length > 0 && <ul aria-label="Selected people" className="mt-2 flex flex-wrap gap-1.5">
          {audience.user_ids.map(id => <li key={id} className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs">{names[id] ?? `User ${id}`}
            <button type="button" aria-label={`Remove ${names[id] ?? `user ${id}`}`} onClick={() => set({ user_ids: audience.user_ids.filter(x => x !== id) })}><X className="h-3 w-3" /></button></li>)}</ul>}</div>

      {audience.cluster_ids.length > 0 && <p className="text-xs text-muted-foreground">{audience.cluster_ids.length} cluster{audience.cluster_ids.length === 1 ? '' : 's'} already selected are kept. Choosing clusters here is not available yet.</p>}
    </>}
    {error && <p role="alert" className="text-xs text-status-error">{error}</p>}
  </div>
}
