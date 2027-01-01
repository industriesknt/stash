// Dates are shown and typed the way he writes them: day first, always. The
// phone's own date picker follows the device locale, which can flip to month
// first, so date fields are plain text in dd/mm/yyyy and converted here.
export function auDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso
}

export function auToIso(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (!m) return null
  const day = Number(m[1])
  const month = Number(m[2])
  const year = Number(m[3])
  const d = new Date(Date.UTC(year, month - 1, day))
  if (d.getUTCDate() !== day || d.getUTCMonth() !== month - 1) return null
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
