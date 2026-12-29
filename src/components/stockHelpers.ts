import type { ProductStock, ProductType, StockStatusFilter } from '../types'

export function categoryBadgeClass(type: ProductType): string {
  if (type === 'Fresco') return 'badge badge-fresco'
  if (type === 'Congelado') return 'badge badge-congelado'
  return 'badge badge-estanteria'
}

export function matchesStockStatus(p: ProductStock, status: StockStatusFilter): boolean {
  if (status === 'low') return p.low_stock
  if (status === 'out') return p.quantity <= 0
  if (status === 'ok') return !p.low_stock && p.quantity > 0
  return true
}

export function stockStatusInfo(p: ProductStock): {
  label: string
  badgeClass: string
  barClass: string
  barWidth: number
  cardClass: string
} {
  if (p.quantity <= 0) {
    return {
      label: 'Agotado',
      badgeClass: 'badge badge-out',
      barClass: 'out',
      barWidth: 0,
      cardClass: 'is-out',
    }
  }
  const refMax = Math.max(p.quantity_alert * 2, p.quantity, 1)
  const pct = Math.min(100, Math.max(8, Math.round((p.quantity / refMax) * 100)))
  if (p.low_stock) {
    return {
      label: 'Stock bajo',
      badgeClass: 'badge badge-low',
      barClass: 'low',
      barWidth: pct,
      cardClass: 'is-low',
    }
  }
  return {
    label: 'OK',
    badgeClass: 'badge badge-ok',
    barClass: 'ok',
    barWidth: pct,
    cardClass: '',
  }
}

export function copyTextFallback(text: string): boolean {
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  document.body.appendChild(textarea)
  textarea.focus()
  textarea.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  document.body.removeChild(textarea)
  return ok
}