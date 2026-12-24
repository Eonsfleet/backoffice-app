/** Platform staff roles the API trusts to give a customer the Administrator role. */
const MAY_ASSIGN_ADMINISTRATOR = ['super_admin', 'superadmin', 'support']

/**
 * Customer roles this staff member may pick. Owner is only given by the
 * "first Owner" action. A user's current role stays listed so the form can show it.
 */
export function assignableRoles<T extends { name: string }>(roles: T[], staffRole?: string, currentRole?: string): T[] {
  return roles.filter((r) => {
    if (r.name === currentRole) return true
    if (r.name === 'owner') return false
    return r.name !== 'administrator' || MAY_ASSIGN_ADMINISTRATOR.includes(staffRole ?? '')
  })
}
