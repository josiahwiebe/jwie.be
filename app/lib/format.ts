const TZ = 'America/Winnipeg'

const fmt = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, ...options }).format(new Date(iso))

/** "December 7, 2025" */
export const longDate = (iso: string) => fmt(iso, { year: 'numeric', month: 'long', day: 'numeric' })
/** "Dec 7" */
export const shortDate = (iso: string) => fmt(iso, { month: 'short', day: 'numeric' })
/** "2025-12-07", for datetime attributes */
export const isoDay = (iso: string) => new Date(iso).toISOString().slice(0, 10)
export const year = (iso: string) => Number(fmt(iso, { year: 'numeric' }))
