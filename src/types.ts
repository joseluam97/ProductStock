export type ProductType = 'Fresco' | 'Congelado' | 'Estanteria'

export type MovementType =
  | 'entrada_compra'
  | 'consumo_cocina'
  | 'merma_caducidad'
  | 'ajuste_inventario'
  | 'salida_regalo'

export type ActiveTab = 'stock' | 'productos' | 'movimientos'

export type StockActionMode = MovementType | 'ajuste_exacto'

export interface ProductStock {
  id: number
  name: string
  type: ProductType
  unit: string
  active: boolean
  created_at: string
  id_stock: number
  quantity: number
  quantity_alert: number
  update_date: string
  low_stock: boolean
}

export interface Movement {
  id: number
  id_stock: number
  type: MovementType
  quantity: number
  date: string
  notes: string | null
  product_id: number
  product_name: string
  product_type: ProductType
  product_unit: string
}

export interface HealthResponse {
  ok: boolean
  db_time?: string
  db_name?: string
  error?: string
}

export const PRODUCT_TYPES: readonly ProductType[] = [
  'Fresco',
  'Congelado',
  'Estanteria',
] as const

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  Fresco: 'Fresco',
  Congelado: 'Congelado',
  Estanteria: 'Estantería',
}

export const UNIT_SUGGESTIONS: readonly string[] = [
  'ud',
  'paquete',
  'kg',
  'g',
  'L',
  'ml',
  'botella',
  'lata',
] as const

export const MOVEMENT_TYPE_META: Record<
  MovementType,
  { label: string; shortLabel: string; tone: 'positive' | 'negative' | 'warning' | 'neutral' | 'purple' }
> = {
  entrada_compra: { label: 'Entrada compra', shortLabel: 'Compra', tone: 'positive' },
  consumo_cocina: { label: 'Consumo cocina', shortLabel: 'Consumo', tone: 'negative' },
  merma_caducidad: { label: 'Merma / Caducidad', shortLabel: 'Merma', tone: 'warning' },
  ajuste_inventario: { label: 'Ajuste inventario', shortLabel: 'Ajuste', tone: 'neutral' },
  salida_regalo: { label: 'Salida regalo', shortLabel: 'Regalo', tone: 'purple' },
}

export function getQuickStep(unit: string): number {
  const normalized = unit.trim().toLowerCase()
  if (normalized === 'g' || normalized === 'gr' || normalized === 'ml') return 100
  if (normalized === 'kg' || normalized === 'l' || normalized === 'litro' || normalized === 'litros') {
    return 0.5
  }
  return 1
}

export function getPresetQuantities(unit: string): number[] {
  const normalized = unit.trim().toLowerCase()
  if (normalized === 'g' || normalized === 'gr' || normalized === 'ml') {
    return [50, 100, 250, 500, 1000]
  }
  if (normalized === 'kg' || normalized === 'l' || normalized === 'litro' || normalized === 'litros') {
    return [0.25, 0.5, 1, 2, 4]
  }
  return [1, 2, 3, 4, 6]
}

export function parseDecimalInput(raw: string): number {
  const normalized = raw.trim().replace(',', '.')
  if (!normalized) return Number.NaN
  return Number(normalized)
}

export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return '0'
  const rounded = Math.round(value * 100) / 100
  if (Number.isInteger(rounded)) return String(rounded)
  return rounded.toFixed(2).replace(/\.?0+$/, '')
}

export function formatSignedQty(value: number): string {
  const prefix = value > 0 ? '+' : ''
  return `${prefix}${formatQty(value)}`
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatTimeShort(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  })
}