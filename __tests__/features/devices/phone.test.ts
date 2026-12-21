import { describe, expect, it } from 'vitest'
import { composePhone, isValidPhone, maxNationalDigits, nationalFrom, parseEntry } from '@/features/devices/phone'

const NG = { code: 'NG', name: 'Nigeria', dial: '+234' }
const GH = { code: 'GH', name: 'Ghana', dial: '+233' }
const US = { code: 'US', name: 'United States', dial: '+1' }
const CA = { code: 'CA', name: 'Canada', dial: '+1' }
const countries = [NG, GH, US, CA]

describe('parseEntry', () => {
  it('keeps digits only', () => {
    expect(parseEntry('80 1234-5678abc', countries, NG).national).toBe('8012345678')
    expect(parseEntry('', countries, NG).national).toBe('')
  })
  it('drops the trunk zero of a local number', () => {
    expect(parseEntry('08012345678', countries, NG).national).toBe('8012345678')
  })
  it('removes the selected country code from a pasted international number', () => {
    expect(parseEntry('+2348012345678', countries, NG)).toEqual({ national: '8012345678' })
    expect(parseEntry('002348012345678', countries, NG)).toEqual({ national: '8012345678' })
    expect(parseEntry('+234 (0) 801 234 5678', countries, NG).national).toBe('8012345678')
  })
  it('switches country when a pasted number belongs to another single-owner code', () => {
    expect(parseEntry('+233241234567', countries, NG)).toEqual({ national: '241234567', country: GH })
  })
  it('keeps the chosen country for a shared dial code', () => {
    expect(parseEntry('+12025550123', countries, CA)).toEqual({ national: '2025550123' })
  })
  it('does not switch country for a plain digit string that merely starts like a code', () => {
    expect(parseEntry('234801234', countries, NG).national).toBe('234801234')
  })
  it('caps the length so the full number stays within 15 digits', () => {
    expect(parseEntry('9'.repeat(30), countries, NG).national).toHaveLength(maxNationalDigits('+234'))
    expect(maxNationalDigits('+234')).toBe(12)
  })
})

describe('nationalFrom / composePhone', () => {
  it('splits a stored international number by the selected dial code', () => {
    expect(nationalFrom('+2348012345678', '+234')).toBe('8012345678')
  })
  it('shows a legacy local number without its trunk zero', () => {
    expect(nationalFrom('08012345678', '+234')).toBe('8012345678')
  })
  it('does not re-code another country’s number', () => {
    expect(nationalFrom('+233241234567', '+234')).toBe('233241234567')
  })
  it('handles empty values', () => {
    expect(nationalFrom('', '+234')).toBe('')
    expect(nationalFrom(undefined, '+234')).toBe('')
  })
  it('composes a full number only when there are digits', () => {
    expect(composePhone('+234', '8012345678')).toBe('+2348012345678')
    expect(composePhone('+234', '')).toBe('')
  })
  it('keeps the national digits when only the country changes', () => {
    const national = nationalFrom('+2348012345678', '+234')
    expect(composePhone('+233', national)).toBe('+2338012345678')
  })
})

describe('isValidPhone', () => {
  it('needs + and 7 to 15 digits', () => {
    expect(isValidPhone('+2348012345678')).toBe(true)
    expect(isValidPhone('+234')).toBe(false)
    expect(isValidPhone('08012345678')).toBe(false)
    expect(isValidPhone('+23480123456789012')).toBe(false)
  })
})
