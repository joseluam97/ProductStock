import type {
  HealthResponse,
  Movement,
  MovementType,
  ProductStock,
  ProductType,
} from './types'

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const { headers, ...rest } = options ?? {}
  const res = await fetch(path, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(headers ?? {}),
    },
  })

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    throw new Error(data.error || `Error HTTP ${res.status}`)
  }
  return data
}

export interface StockSnapshot {
  id_stock: number
  id_producto: number
  quantity: number
  quantity_alert: number
  update_date: string
  low_stock: boolean
  movement_count: number
  last_movement_date: string | null
}

export interface StockPatchResponse {
  stock: StockSnapshot
  movement: Movement | null
}

export interface MovementCreateResponse {
  movement: Movement
  stock: StockSnapshot
}

export interface MovementDeleteResponse {
  ok: boolean
  deleted_id: number
  stock: StockSnapshot
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health')
}

export function getProductos(includeInactive = true): Promise<ProductStock[]> {
  return request<ProductStock[]>(
    `/api/productos?includeInactive=${includeInactive ? 'true' : 'false'}`
  )
}

export function createProducto(payload: {
  name: string
  type: ProductType
  unit: string
  quantity: number
  quantity_alert: number
}): Promise<ProductStock> {
  return request<ProductStock>('/api/productos', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateProducto(
  id: number,
  payload: {
    name?: string
    type?: ProductType
    unit?: string
    active?: boolean
    quantity_alert?: number
  }
): Promise<ProductStock> {
  return request<ProductStock>(`/api/productos/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function adjustExactStock(
  idStock: number,
  payload: { new_quantity: number; notes?: string | null }
): Promise<StockPatchResponse> {
  return request<StockPatchResponse>(`/api/stock/${idStock}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export function getMovimientos(params?: {
  id_stock?: number
  type?: MovementType
  search?: string
  limit?: number
}): Promise<Movement[]> {
  const query = new URLSearchParams()
  if (params?.id_stock) query.set('id_stock', String(params.id_stock))
  if (params?.type) query.set('type', params.type)
  if (params?.search) query.set('search', params.search)
  if (params?.limit) query.set('limit', String(params.limit))
  const qs = query.toString()
  return request<Movement[]>(`/api/movimientos${qs ? `?${qs}` : ''}`)
}

export function createMovimiento(payload: {
  id_stock: number
  type: MovementType
  quantity: number
  notes?: string | null
}): Promise<MovementCreateResponse> {
  return request<MovementCreateResponse>('/api/movimientos', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function deleteMovimiento(id: number): Promise<MovementDeleteResponse> {
  return request<MovementDeleteResponse>(`/api/movimientos/${id}`, {
    method: 'DELETE',
  })
}