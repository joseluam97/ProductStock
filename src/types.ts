export type ProductType = 'Fresco' | 'Congelado' | 'Estanteria'

export type MovementType =
  | 'entrada_compra'
  | 'consumo_cocina'
  | 'merma_caducidad'
  | 'ajuste_inventario'
  | 'salida_regalo'

export type ActiveTab = 'stock' | 'productos' | 'movimientos'

export type StockActionMode = MovementType | 'ajuste_exacto'

export type ProductSortOption =
  | 'most_used'
  | 'name_asc'
  | 'name_desc'
  | 'qty_asc'
  | 'qty_desc'
  | 'recent'
  | 'category'

export type StockStatusFilter = 'Todos' | 'low' | 'out' | 'ok'

export type MovementSortOption = 'newest' | 'oldest' | 'qty_desc' | 'product_asc'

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
  movement_count: number
  last_movement_date: string | null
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

export const PRODUCT_SORT_OPTIONS: readonly {
  value: ProductSortOption
  label: string
}[] = [
  { value: 'most_used', label: 'Más usados (mov. ↓, A–Z)' },
  { value: 'name_asc', label: 'Nombre (A → Z)' },
  { value: 'name_desc', label: 'Nombre (Z → A)' },
  { value: 'qty_asc', label: 'Stock (menor → mayor)' },
  { value: 'qty_desc', label: 'Stock (mayor → menor)' },
  { value: 'recent', label: 'Última actualización' },
  { value: 'category', label: 'Categoría y uso' },
] as const

export const STOCK_STATUS_OPTIONS: readonly {
  value: StockStatusFilter
  label: string
}[] = [
  { value: 'Todos', label: 'Todos' },
  { value: 'low', label: 'Stock bajo (≤ mín.)' },
  { value: 'out', label: 'Agotados (= 0)' },
  { value: 'ok', label: 'Con stock (OK)' },
] as const

export const MOVEMENT_SORT_OPTIONS: readonly {
  value: MovementSortOption
  label: string
}[] = [
  { value: 'newest', label: 'Más recientes' },
  { value: 'oldest', label: 'Más antiguos' },
  { value: 'qty_desc', label: 'Mayor variación' },
  { value: 'product_asc', label: 'Producto (A → Z)' },
] as const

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
  {
    label: string
    shortLabel: string
    tone: 'positive' | 'negative' | 'warning' | 'neutral' | 'purple'
  }
> = {
  entrada_compra: { label: 'Entrada compra', shortLabel: 'Compra', tone: 'positive' },
  consumo_cocina: { label: 'Consumo cocina', shortLabel: 'Consumo', tone: 'negative' },
  merma_caducidad: { label: 'Merma / Caducidad', shortLabel: 'Merma', tone: 'warning' },
  ajuste_inventario: { label: 'Ajuste inventario', shortLabel: 'Ajuste', tone: 'neutral' },
  salida_regalo: { label: 'Salida regalo', shortLabel: 'Regalo', tone: 'purple' },
}

const esCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

export function compareNamesEs(a: string, b: string): number {
  return esCollator.compare(a, b)
}

export function sortProducts(
  list: readonly ProductStock[],
  sort: ProductSortOption,
  prioritizeActive = false
): ProductStock[] {
  return [...list].sort((a, b) => {
    if (prioritizeActive && a.active !== b.active) {
      return a.active ? -1 : 1
    }

    switch (sort) {
      case 'most_used': {
        const diff = b.movement_count - a.movement_count
        return diff !== 0 ? diff : compareNamesEs(a.name, b.name)
      }
      case 'name_asc':
        return compareNamesEs(a.name, b.name)
      case 'name_desc':
        return compareNamesEs(b.name, a.name)
      case 'qty_asc': {
        const diff = a.quantity - b.quantity
        return diff !== 0 ? diff : compareNamesEs(a.name, b.name)
      }
      case 'qty_desc': {
        const diff = b.quantity - a.quantity
        return diff !== 0 ? diff : compareNamesEs(a.name, b.name)
      }
      case 'recent': {
        const timeA = Date.parse(a.update_date) || 0
        const timeB = Date.parse(b.update_date) || 0
        const diff = timeB - timeA
        return diff !== 0 ? diff : compareNamesEs(a.name, b.name)
      }
      case 'category': {
        const catDiff = PRODUCT_TYPES.indexOf(a.type) - PRODUCT_TYPES.indexOf(b.type)
        if (catDiff !== 0) return catDiff
        const movDiff = b.movement_count - a.movement_count
        return movDiff !== 0 ? movDiff : compareNamesEs(a.name, b.name)
      }
    }
  })
}

export function getQuickStep(unit: string): number {
  const normalized = unit.trim().toLowerCase()
  if (normalized === 'g' || normalized === 'gr' || normalized === 'ml') return 100
  if (
    normalized === 'kg' ||
    normalized === 'l' ||
    normalized === 'litro' ||
    normalized === 'litros'
  ) {
    return 0.5
  }
  return 1
}

export function getPresetQuantities(unit: string): number[] {
  const normalized = unit.trim().toLowerCase()
  if (normalized === 'g' || normalized === 'gr' || normalized === 'ml') {
    return [50, 100, 250, 500, 1000]
  }
  if (
    normalized === 'kg' ||
    normalized === 'l' ||
    normalized === 'litro' ||
    normalized === 'litros'
  ) {
    return [0.25, 0.5, 1, 2, 4]
  }
  return [0.5, 1, 2, 3, 4, 6]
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