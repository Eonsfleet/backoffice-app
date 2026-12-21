import type { Role } from '@/features/roles/api'

export const INSTALLER_ROLE = 'installer'

const normalize = (v: string) => v.trim().toLowerCase().replace(/[\s-]+/g, '_')

/**
 * The role name sent when inviting an installer. Uses the admin role list's own spelling when it
 * has an installer role (so a renamed role such as "Installer" still matches), else 'installer'.
 */
export function resolveInstallerRole(roles: Pick<Role, 'name'>[] | undefined): string {
  return roles?.find(r => normalize(r.name) === INSTALLER_ROLE)?.name ?? INSTALLER_ROLE
}
