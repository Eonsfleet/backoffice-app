import { describe, expect, it } from 'vitest'
import { resolveInstallerRole } from '@/features/platform/installer-invite'

describe('resolveInstallerRole', () => {
  it('defaults to installer when no roles are loaded', () => {
    expect(resolveInstallerRole(undefined)).toBe('installer')
    expect(resolveInstallerRole([])).toBe('installer')
  })
  it('uses the role list spelling when an installer role exists', () => {
    expect(resolveInstallerRole([{ name: 'support' }, { name: 'Installer' }])).toBe('Installer')
    expect(resolveInstallerRole([{ name: 'field-installer' }])).toBe('installer')
  })
  it('does not pick unrelated roles', () => {
    expect(resolveInstallerRole([{ name: 'support' }, { name: 'finance' }])).toBe('installer')
  })
})
