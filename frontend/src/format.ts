export const CHART_COLORS = [
  '#0c8b69',
  '#7657d6',
  '#d68b2f',
  '#d95061',
  '#2f7dc4',
  '#19a39e',
  '#869695',
]

export function inr(value?: number | null, decimals = 0): string {
  if (value == null || Number.isNaN(value)) return '—'
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(value)
}
