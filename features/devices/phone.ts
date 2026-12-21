/**
 * Phone handling for the device form: the country's dial code is a fixed prefix shown beside the
 * input, and the input itself holds digits only (the "national number"). The form value stays a
 * full international number (+<dial><national>), which is what the API receives.
 */
export interface Dialable { code: string; name: string; dial: string }

const MAX_TOTAL_DIGITS = 15            // E.164
export const MIN_NATIONAL_DIGITS = 6

const digitsOf = (v: string) => v.replace(/\D/g, '')
const dialDigits = (dial: string) => dial.replace(/\D/g, '')

/** Maximum digits the input accepts for a country, so dial + national never exceeds E.164. */
export const maxNationalDigits = (dial: string) => MAX_TOTAL_DIGITS - dialDigits(dial).length

/** National digits from a stored value (full international, or a legacy local number). */
export function nationalFrom(stored: string | null | undefined, dial: string): string {
  const v = (stored ?? '').trim()
  const digits = digitsOf(v)
  const dd = dialDigits(dial)
  if (!digits) return ''
  if (v.startsWith('+') || v.startsWith('00')) {
    const international = v.startsWith('00') ? digits.slice(2) : digits
    if (dd && international.startsWith(dd)) return international.slice(dd.length).replace(/^0+/, '')
    return international            // another country's number: shown as-is, never silently re-coded
  }
  return digits.replace(/^0+/, '')  // local format: drop the trunk zero
}

/** The form value for a country + national digits ('' when no digits yet). */
export function composePhone(dial: string, national: string): string {
  return national ? `${dial}${national}` : ''
}

export interface EntryResult { national: string; country?: Dialable }

/**
 * Turns what was typed or pasted into national digits. Anything that is not a digit is dropped.
 * A pasted international number (starting "+" or "00") has its code removed: if it is the selected
 * country's code the digits are used as they are; if it is another country's (and that dial code
 * belongs to exactly one country) that country is returned so the form can switch to it.
 */
export function parseEntry(raw: string, countries: readonly Dialable[], selected: Dialable | undefined): EntryResult {
  const v = raw.trim()
  const digits = digitsOf(v)
  const international = v.startsWith('+') || v.startsWith('00')
  if (!international) return { national: capped(digits.replace(/^0+/, ''), selected) }

  const intl = v.startsWith('00') ? digits.slice(2) : digits
  const selectedDd = selected ? dialDigits(selected.dial) : ''
  if (selected && intl.startsWith(selectedDd)) return { national: capped(intl.slice(selectedDd.length).replace(/^0+/, ''), selected) }

  // Longest dial code first, so +1xxx never reads as another code.
  const dials = [...new Set(countries.map(c => dialDigits(c.dial)))].sort((a, b) => b.length - a.length)
  const match = dials.find(d => intl.startsWith(d))
  if (match) {
    const owners = countries.filter(c => dialDigits(c.dial) === match)
    if (owners.length === 1) return { national: capped(intl.slice(match.length).replace(/^0+/, ''), owners[0]), country: owners[0] }
    return { national: capped(intl.slice(match.length).replace(/^0+/, ''), selected) }   // shared code (+1): keep the chosen country
  }
  return { national: capped(intl, selected) }
}

function capped(national: string, country: Dialable | undefined) {
  return country ? national.slice(0, maxNationalDigits(country.dial)) : national.slice(0, MAX_TOTAL_DIGITS)
}

/** True for a complete international number: + then 7 to 15 digits. */
export const isValidPhone = (v: string) => /^\+\d{7,15}$/.test(v)
