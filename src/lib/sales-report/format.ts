export function formatSalesReportEuro(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0
  const fixed = n.toFixed(2)
  const [intPart, dec] = fixed.split('.')
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `€ ${withDots},${dec}`
}

export function formatSalesReportPct(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0
  const sign = n >= 0 ? '+' : ''
  return `${sign}${n.toFixed(2).replace('.', ',')}%`
}