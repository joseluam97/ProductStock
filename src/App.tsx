import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  adjustExactStock,
  createMovimiento,
  createProducto,
  deleteMovimiento,
  getHealth,
  getMovimientos,
  getProductos,
  updateProducto,
} from './api'
import type { StockSnapshot } from './api'
import type {
  ActiveTab,
  HealthResponse,
  Movement,
  MovementSortOption,
  MovementType,
  ProductSortOption,
  ProductStock,
  ProductType,
  StockActionMode,
  StockStatusFilter,
} from './types'
import {
  MOVEMENT_SORT_OPTIONS,
  MOVEMENT_TYPE_META,
  PRODUCT_SORT_OPTIONS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  STOCK_STATUS_OPTIONS,
  UNIT_SUGGESTIONS,
  compareNamesEs,
  formatDateTime,
  formatQty,
  formatSignedQty,
  formatTimeShort,
  getPresetQuantities,
  getQuickStep,
  parseDecimalInput,
  sortProducts,
} from './types'

type ToastState = {
  message: string
  tone: 'info' | 'error'
  undoMovementId?: number
}

function categoryBadgeClass(type: ProductType): string {
  if (type === 'Fresco') return 'badge badge-fresco'
  if (type === 'Congelado') return 'badge badge-congelado'
  return 'badge badge-estanteria'
}

function matchesStockStatus(p: ProductStock, status: StockStatusFilter): boolean {
  if (status === 'low') return p.low_stock
  if (status === 'out') return p.quantity <= 0
  if (status === 'ok') return !p.low_stock && p.quantity > 0
  return true
}

function stockStatusInfo(p: ProductStock): {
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

function copyTextFallback(text: string): boolean {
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

/* Iconos SVG integrados */
function IconBox() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  )
}

function IconTag() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z" />
      <circle cx="7" cy="7" r="1.2" fill="currentColor" />
    </svg>
  )
}

function IconHistory() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
      <path d="M3 3v5h5" />
      <path d="M12 7v5l4 2" />
    </svg>
  )
}

function IconSearch() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  )
}

function IconPlus() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  )
}

function IconX() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  )
}

function IconMenu() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
    </svg>
  )
}

function IconRefresh({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg className={spinning ? 'spin' : undefined} width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
    </svg>
  )
}

function IconGrid() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="7" height="7" x="3" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="3" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
      <rect width="7" height="7" x="3" y="14" rx="1" />
    </svg>
  )
}

function IconList() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 6h13" />
      <path d="M8 12h13" />
      <path d="M8 18h13" />
      <path d="M3 6h.01" />
      <path d="M3 12h.01" />
      <path d="M3 18h.01" />
    </svg>
  )
}

function IconEdit() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  )
}

function IconCopy() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="14" height="14" x="8" y="8" rx="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  )
}

function IconKitchenBrand() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="3" width="16" height="18" rx="3" />
      <path d="M4 10h16" />
      <path d="M8 6.5v1" />
      <path d="M8 13.5v3" />
    </svg>
  )
}

/* Modal: Crear / Editar producto */
interface ProductModalProps {
  product: ProductStock | null
  onClose: () => void
  onSaved: (saved: ProductStock, isNew: boolean) => void
}

function ProductModal({ product, onClose, onSaved }: ProductModalProps) {
  const isNew = product === null
  const [name, setName] = useState(product?.name ?? '')
  const [type, setType] = useState<ProductType>(product?.type ?? 'Fresco')
  const [unit, setUnit] = useState(product?.unit ?? 'ud')
  const [initialQty, setInitialQty] = useState('0')
  const [alertQty, setAlertQty] = useState(product ? String(product.quantity_alert) : '1')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const cleanName = name.trim()
    const cleanUnit = unit.trim() || 'ud'
    const parsedAlert = parseDecimalInput(alertQty)
    const parsedInit = parseDecimalInput(initialQty)

    if (!cleanName) {
      setError('Introduce el nombre del producto.')
      return
    }
    if (!Number.isFinite(parsedAlert) || parsedAlert < 0) {
      setError('La alerta mínima debe ser un número igual o mayor que 0.')
      return
    }
    if (isNew && (!Number.isFinite(parsedInit) || parsedInit < 0)) {
      setError('El stock inicial debe ser un número igual o mayor que 0.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      if (isNew) {
        const created = await createProducto({
          name: cleanName,
          type,
          unit: cleanUnit,
          quantity: parsedInit,
          quantity_alert: parsedAlert,
        })
        onSaved(created, true)
      } else {
        const updated = await updateProducto(product.id, {
          name: cleanName,
          type,
          unit: cleanUnit,
          quantity_alert: parsedAlert,
        })
        onSaved(updated, false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{isNew ? 'Nuevo producto' : 'Editar producto'}</h2>
            <p className="modal-subtitle">
              {isNew
                ? 'Se añadirá al catálogo y a la pantalla de Stock.'
                : 'Actualiza los datos o el nivel mínimo de alerta.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <IconX />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="prod-name">Nombre</label>
            <input
              id="prod-name"
              type="text"
              placeholder="Ej. Tomate frito, Pechuga de pollo..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>

          <div className="field">
            <label>Categoría</label>
            <div className="segmented-grid">
              {PRODUCT_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`seg-btn ${type === t ? 'active' : ''}`}
                  onClick={() => setType(t)}
                >
                  {PRODUCT_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="prod-unit">Unidad de medida</label>
            <div className="preset-row">
              {UNIT_SUGGESTIONS.map((u) => (
                <button
                  key={u}
                  type="button"
                  className={`preset-btn ${unit.trim() === u ? 'active' : ''}`}
                  onClick={() => setUnit(u)}
                >
                  {u}
                </button>
              ))}
            </div>
            <input
              id="prod-unit"
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="ud, kg, g, L, ml, paquete..."
            />
          </div>

          <div className="form-row-2">
            {isNew && (
              <div className="field">
                <label htmlFor="prod-init">Stock inicial</label>
                <input
                  id="prod-init"
                  type="text"
                  inputMode="decimal"
                  value={initialQty}
                  onChange={(e) => setInitialQty(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="prod-alert">Avisar si queda ≤</label>
              <input
                id="prod-alert"
                type="text"
                inputMode="decimal"
                value={alertQty}
                onChange={(e) => setAlertQty(e.target.value)}
              />
            </div>
          </div>

          {!isNew && (
            <p className="field-hint">
              Stock actual:{' '}
              <strong>
                {formatQty(product.quantity)} {product.unit}
              </strong>
              . Para corregirlo, usa <strong>Mover → Ajuste</strong> en la pestaña Stock y así queda registrado en Movimientos.
            </p>
          )}

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : isNew ? 'Crear producto' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/* Modal: Registrar movimiento o ajuste exacto */
interface MovementModalProps {
  products: ProductStock[]
  initialProductIdStock: number | null
  onClose: () => void
  onCompleted: (result: {
    stock: StockSnapshot
    movement: Movement | null
    toastMessage: string
  }) => void
}

const MODAL_MODES: readonly {
  id: StockActionMode
  label: string
  tone: string
}[] = [
  { id: 'consumo_cocina', label: 'Consumo', tone: 'mode-negative' },
  { id: 'entrada_compra', label: 'Compra', tone: 'mode-positive' },
  { id: 'merma_caducidad', label: 'Merma', tone: 'mode-warning' },
  { id: 'salida_regalo', label: 'Regalo', tone: 'mode-purple' },
  { id: 'ajuste_exacto', label: 'Ajuste', tone: 'mode-neutral' },
]

function MovementModal({
  products,
  initialProductIdStock,
  onClose,
  onCompleted,
}: MovementModalProps) {
  const defaultProduct =
    products.find((p) => p.id_stock === initialProductIdStock) ?? products[0] ?? null

  const [selectedIdStock, setSelectedIdStock] = useState<number>(defaultProduct?.id_stock ?? 0)
  const [mode, setMode] = useState<StockActionMode>('consumo_cocina')
  const [amountInput, setAmountInput] = useState<string>(() =>
    defaultProduct ? String(getQuickStep(defaultProduct.unit)) : '1'
  )
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedProduct = useMemo(
    () => products.find((p) => p.id_stock === selectedIdStock) ?? null,
    [products, selectedIdStock]
  )

  const parsedValue = parseDecimalInput(amountInput)
  const presets = selectedProduct ? getPresetQuantities(selectedProduct.unit) : [0.5, 1, 2, 3, 5]

  const previewResult = useMemo(() => {
    if (!selectedProduct || !Number.isFinite(parsedValue)) {
      return {
        valid: false,
        nextQty: selectedProduct?.quantity ?? 0,
        diff: 0,
        msg: 'Introduce una cantidad válida',
      }
    }
    if (mode === 'ajuste_exacto') {
      if (parsedValue < 0) {
        return {
          valid: false,
          nextQty: parsedValue,
          diff: 0,
          msg: 'La cantidad real no puede ser negativa',
        }
      }
      const rounded = Math.round(parsedValue * 100) / 100
      return {
        valid: true,
        nextQty: rounded,
        diff: Math.round((rounded - selectedProduct.quantity) * 100) / 100,
        msg: '',
      }
    }
    if (parsedValue <= 0) {
      return {
        valid: false,
        nextQty: selectedProduct.quantity,
        diff: 0,
        msg: 'La cantidad debe ser mayor que 0',
      }
    }
    const delta = mode === 'entrada_compra' ? parsedValue : -parsedValue
    const nextQty = Math.round((selectedProduct.quantity + delta) * 100) / 100
    if (nextQty < 0) {
      return {
        valid: false,
        nextQty,
        diff: delta,
        msg: 'No hay suficiente stock para descontar esa cantidad',
      }
    }
    return { valid: true, nextQty, diff: delta, msg: '' }
  }, [selectedProduct, parsedValue, mode])

  function handleSelectMode(nextMode: StockActionMode) {
    setMode(nextMode)
    setError(null)
    if (!selectedProduct) return
    if (nextMode === 'ajuste_exacto') {
      setAmountInput(formatQty(selectedProduct.quantity))
    } else if (mode === 'ajuste_exacto') {
      setAmountInput(String(getQuickStep(selectedProduct.unit)))
    }
  }

  function handleSelectProduct(nextIdStock: number) {
    setSelectedIdStock(nextIdStock)
    const nextProd = products.find((p) => p.id_stock === nextIdStock)
    if (!nextProd) return
    if (mode === 'ajuste_exacto') {
      setAmountInput(formatQty(nextProd.quantity))
    } else {
      setAmountInput(String(getQuickStep(nextProd.unit)))
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!selectedProduct) {
      setError('Selecciona un producto.')
      return
    }
    if (!previewResult.valid) {
      setError(previewResult.msg)
      return
    }

    setSaving(true)
    setError(null)
    try {
      if (mode === 'ajuste_exacto') {
        const res = await adjustExactStock(selectedProduct.id_stock, {
          new_quantity: previewResult.nextQty,
          notes: notes.trim() || 'Ajuste de inventario',
        })
        onCompleted({
          stock: res.stock,
          movement: res.movement,
          toastMessage: res.movement
            ? `Ajustado ${selectedProduct.name} a ${formatQty(res.stock.quantity)} ${selectedProduct.unit}`
            : `Sin cambios en ${selectedProduct.name}`,
        })
      } else {
        const movType: MovementType = mode
        const res = await createMovimiento({
          id_stock: selectedProduct.id_stock,
          type: movType,
          quantity: parsedValue,
          notes: notes.trim() || null,
        })
        onCompleted({
          stock: res.stock,
          movement: res.movement,
          toastMessage: `${MOVEMENT_TYPE_META[movType].shortLabel}: ${formatSignedQty(res.movement.quantity)} ${selectedProduct.unit} de ${selectedProduct.name}`,
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al guardar el movimiento.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="modal-overlay modal-overlay-movement"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div className="modal-card modal-movement">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              {initialProductIdStock && selectedProduct
                ? selectedProduct.name
                : 'Registrar movimiento'}
            </h2>
            <p className="modal-subtitle">
              {selectedProduct
                ? `Stock actual: ${formatQty(selectedProduct.quantity)} ${selectedProduct.unit} · ${PRODUCT_TYPE_LABELS[selectedProduct.type]}`
                : 'Elige un producto para actualizar su inventario.'}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <IconX />
          </button>
        </div>

        <form className="form-grid" onSubmit={handleSubmit}>
          {!initialProductIdStock && (
            <div className="field">
              <label htmlFor="mov-product">Producto</label>
              <select
                id="mov-product"
                value={selectedIdStock}
                onChange={(e) => handleSelectProduct(Number(e.target.value))}
              >
                {products.map((p) => (
                  <option key={p.id_stock} value={p.id_stock}>
                    {p.name} ({formatQty(p.quantity)} {p.unit})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="field">
            <label>Tipo de operación</label>
            <div className="segmented-grid-5">
              {MODAL_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`seg-btn ${m.tone} ${mode === m.id ? 'active' : ''}`}
                  onClick={() => handleSelectMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="mov-qty">
              {mode === 'ajuste_exacto'
                ? `Cantidad real en casa (${selectedProduct?.unit ?? 'ud'})`
                : `Cantidad (${selectedProduct?.unit ?? 'ud'})`}
            </label>
            {mode !== 'ajuste_exacto' && (
              <div className="preset-row">
                {presets.map((val) => (
                  <button
                    key={val}
                    type="button"
                    className={`preset-btn ${parsedValue === val ? 'active' : ''}`}
                    onClick={() => setAmountInput(String(val))}
                  >
                    {val}
                  </button>
                ))}
              </div>
            )}
            <input
              id="mov-qty"
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder={mode === 'ajuste_exacto' ? 'Ej. 2' : 'Ej. 1'}
            />
          </div>

          {selectedProduct && (
            <div className={`preview-box ${previewResult.valid ? '' : 'invalid'}`}>
              {previewResult.valid ? (
                <>
                  <span>
                    {formatQty(selectedProduct.quantity)} →{' '}
                    <strong>
                      {formatQty(previewResult.nextQty)} {selectedProduct.unit}
                    </strong>
                  </span>
                  <strong>
                    {previewResult.diff === 0
                      ? 'Sin cambio'
                      : `${formatSignedQty(previewResult.diff)} ${selectedProduct.unit}`}
                  </strong>
                </>
              ) : (
                <span>{previewResult.msg}</span>
              )}
            </div>
          )}

          <div className="field">
            <label htmlFor="mov-notes">Notas (opcional)</label>
            <textarea
              id="mov-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                mode === 'entrada_compra'
                  ? 'Ej. Compra semanal...'
                  : mode === 'merma_caducidad'
                  ? 'Ej. Caducado...'
                  : 'Ej. Cena, conteo rápido...'
              }
            />
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving || !previewResult.valid || !selectedProduct}
            >
              {saving ? 'Guardando...' : 'Confirmar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('stock')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [products, setProducts] = useState<ProductStock[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  /* Filtros y ordenación Stock */
  const [stockSearch, setStockSearch] = useState('')
  const [stockCategory, setStockCategory] = useState<'Todos' | ProductType>('Todos')
  const [stockStatus, setStockStatus] = useState<StockStatusFilter>('Todos')
  const [stockSort, setStockSort] = useState<ProductSortOption>('most_used')
  const [stockView, setStockView] = useState<'grid' | 'table'>('grid')
  const [busyStockIds, setBusyStockIds] = useState<Set<number>>(() => new Set())

  /* Filtros y ordenación Productos */
  const [prodSearch, setProdSearch] = useState('')
  const [prodFilterType, setProdFilterType] = useState<'Todos' | ProductType>('Todos')
  const [prodStatus, setProdStatus] = useState<StockStatusFilter>('Todos')
  const [prodSort, setProdSort] = useState<ProductSortOption>('most_used')
  const [showInactive, setShowInactive] = useState(false)
  const [busyProductIds, setBusyProductIds] = useState<Set<number>>(() => new Set())

  /* Filtros y ordenación Movimientos */
  const [movSearch, setMovSearch] = useState('')
  const [movFilterType, setMovFilterType] = useState<'Todos' | MovementType>('Todos')
  const [movCategory, setMovCategory] = useState<'Todos' | ProductType>('Todos')
  const [movSort, setMovSort] = useState<MovementSortOption>('newest')
  const [movFilterProduct, setMovFilterProduct] = useState<{
    id_stock: number
    name: string
  } | null>(null)
  const [confirmUndoId, setConfirmUndoId] = useState<number | null>(null)
  const [busyMovIds, setBusyMovIds] = useState<Set<number>>(() => new Set())

  /* Modales */
  const [productModalState, setProductModalState] = useState<{
    open: boolean
    product: ProductStock | null
  }>({ open: false, product: null })

  const [movementModalState, setMovementModalState] = useState<{
    open: boolean
    idStock: number | null
  }>({ open: false, idStock: null })

  /* Notificación Toast */
  const [toast, setToast] = useState<ToastState | null>(null)
  const toastTimerRef = useRef<number | null>(null)

  const showToast = useCallback(
    (message: string, tone: 'info' | 'error' = 'info', undoMovementId?: number) => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current)
      }
      setToast({ message, tone, undoMovementId })
      toastTimerRef.current = window.setTimeout(
        () => {
          setToast(null)
          toastTimerRef.current = null
        },
        undoMovementId ? 6500 : 3800
      )
    },
    []
  )

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current)
      toastTimerRef.current = null
    }
    setToast(null)
  }, [])

  const loadAll = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true)
    } else {
      setRefreshing(true)
    }
    setLoadError(null)
    try {
      const [h, prods, movs] = await Promise.all([
        getHealth().catch((err: unknown) => ({
          ok: false,
          error: err instanceof Error ? err.message : 'Sin conexión',
        })),
        getProductos(true),
        getMovimientos({ limit: 150 }),
      ])
      setHealth(h)
      setProducts(prods)
      setMovements(movs)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo cargar la información.'
      setLoadError(msg)
      setHealth({ ok: false, error: msg })
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void loadAll(true)
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [loadAll])

  /* Cerrar modales con Escape */
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setProductModalState({ open: false, product: null })
        setMovementModalState({ open: false, idStock: null })
        setMobileMenuOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  /* Derivados de estado */
  const activeProducts = useMemo(() => products.filter((p) => p.active), [products])

  const stats = useMemo(() => {
    let low = 0
    let out = 0
    let fresco = 0
    let congelado = 0
    let estanteria = 0
    for (const p of activeProducts) {
      if (p.low_stock) low += 1
      if (p.quantity <= 0) out += 1
      if (p.type === 'Fresco') fresco += 1
      else if (p.type === 'Congelado') congelado += 1
      else estanteria += 1
    }
    return { total: activeProducts.length, low, out, fresco, congelado, estanteria }
  }, [activeProducts])

  const filteredStock = useMemo(() => {
    const q = stockSearch.trim().toLowerCase()
    const filtered = activeProducts.filter((p) => {
      if (!matchesStockStatus(p, stockStatus)) return false
      if (stockCategory !== 'Todos' && p.type !== stockCategory) return false
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !PRODUCT_TYPE_LABELS[p.type].toLowerCase().includes(q) &&
        !p.unit.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
    return sortProducts(filtered, stockSort, false)
  }, [activeProducts, stockStatus, stockCategory, stockSearch, stockSort])

  const hasCustomStockControls =
    stockSearch.trim() !== '' ||
    stockCategory !== 'Todos' ||
    stockStatus !== 'Todos' ||
    stockSort !== 'most_used'

  const filteredProducts = useMemo(() => {
    const q = prodSearch.trim().toLowerCase()
    const filtered = products.filter((p) => {
      if (!showInactive && !p.active) return false
      if (!matchesStockStatus(p, prodStatus)) return false
      if (prodFilterType !== 'Todos' && p.type !== prodFilterType) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.unit.toLowerCase().includes(q)) return false
      return true
    })
    return sortProducts(filtered, prodSort, true)
  }, [products, showInactive, prodStatus, prodFilterType, prodSearch, prodSort])

  const hasCustomProdControls =
    prodSearch.trim() !== '' ||
    prodFilterType !== 'Todos' ||
    prodStatus !== 'Todos' ||
    showInactive ||
    prodSort !== 'most_used'

  const filteredMovements = useMemo(() => {
    const q = movSearch.trim().toLowerCase()
    const filtered = movements.filter((m) => {
      if (movFilterProduct && m.id_stock !== movFilterProduct.id_stock) return false
      if (movFilterType !== 'Todos' && m.type !== movFilterType) return false
      if (movCategory !== 'Todos' && m.product_type !== movCategory) return false
      if (q) {
        const hitName = m.product_name.toLowerCase().includes(q)
        const hitNotes = (m.notes ?? '').toLowerCase().includes(q)
        if (!hitName && !hitNotes) return false
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      switch (movSort) {
        case 'newest': {
          const diff = (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)
          return diff !== 0 ? diff : b.id - a.id
        }
        case 'oldest': {
          const diff = (Date.parse(a.date) || 0) - (Date.parse(b.date) || 0)
          return diff !== 0 ? diff : a.id - b.id
        }
        case 'qty_desc': {
          const diff = Math.abs(b.quantity) - Math.abs(a.quantity)
          return diff !== 0 ? diff : (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)
        }
        case 'product_asc': {
          const nameDiff = compareNamesEs(a.product_name, b.product_name)
          return nameDiff !== 0 ? nameDiff : (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0)
        }
      }
    })
  }, [movements, movFilterProduct, movFilterType, movCategory, movSearch, movSort])

  const hasCustomMovControls =
    movSearch.trim() !== '' ||
    movFilterType !== 'Todos' ||
    movCategory !== 'Todos' ||
    movFilterProduct !== null ||
    movSort !== 'newest'

  /* Acciones rápidas */
  function patchLocalStock(snapshot: StockSnapshot) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id_stock === snapshot.id_stock
          ? {
              ...p,
              quantity: snapshot.quantity,
              quantity_alert: snapshot.quantity_alert,
              update_date: snapshot.update_date,
              low_stock: snapshot.low_stock,
              movement_count: snapshot.movement_count,
              last_movement_date: snapshot.last_movement_date,
            }
          : p
      )
    )
  }

  async function handleQuickStep(
    p: ProductStock,
    direction: 'minus' | 'plus',
    customStep?: number
  ) {
    const step = customStep ?? getQuickStep(p.unit)
    const isMinus = direction === 'minus'
    if (isMinus && p.quantity <= 0) return

    const amount = Math.round((isMinus ? Math.min(step, p.quantity) : step) * 100) / 100
    if (amount <= 0) return
    const movType: MovementType = isMinus ? 'consumo_cocina' : 'entrada_compra'

    setBusyStockIds((prev) => new Set(prev).add(p.id_stock))
    try {
      const res = await createMovimiento({
        id_stock: p.id_stock,
        type: movType,
        quantity: amount,
      })
      patchLocalStock(res.stock)
      setMovements((prev) => [res.movement, ...prev].slice(0, 150))
      showToast(
        `${MOVEMENT_TYPE_META[movType].shortLabel}: ${formatSignedQty(res.movement.quantity)} ${p.unit} de ${p.name}`,
        'info',
        res.movement.id
      )
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al actualizar stock.', 'error')
    } finally {
      setBusyStockIds((prev) => {
        const next = new Set(prev)
        next.delete(p.id_stock)
        return next
      })
    }
  }

  async function handleUndoMovement(movId: number) {
    setBusyMovIds((prev) => new Set(prev).add(movId))
    try {
      const res = await deleteMovimiento(movId)
      patchLocalStock(res.stock)
      setMovements((prev) => prev.filter((m) => m.id !== movId))
      setConfirmUndoId(null)
      showToast('Movimiento deshecho y stock restaurado.')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo deshacer el movimiento.', 'error')
    } finally {
      setBusyMovIds((prev) => {
        const next = new Set(prev)
        next.delete(movId)
        return next
      })
    }
  }

  async function handleToggleActive(p: ProductStock) {
    setBusyProductIds((prev) => new Set(prev).add(p.id))
    try {
      const updated = await updateProducto(p.id, { active: !p.active })
      setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
      showToast(updated.active ? `${updated.name} reactivado.` : `${updated.name} desactivado.`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error al cambiar el estado.', 'error')
    } finally {
      setBusyProductIds((prev) => {
        const next = new Set(prev)
        next.delete(p.id)
        return next
      })
    }
  }

  async function handleCopyShoppingList() {
    const lowItems = sortProducts(
      activeProducts.filter((p) => p.low_stock),
      'most_used'
    )
    if (lowItems.length === 0) {
      showToast('No hay productos en stock bajo ahora mismo.')
      return
    }
    const lines = [
      'Lista de la compra (ProductStock):',
      ...lowItems.map(
        (p) =>
          `- ${p.name}: queda ${formatQty(p.quantity)} ${p.unit} (mín. ${formatQty(p.quantity_alert)})`
      ),
    ]
    const text = lines.join('\n')
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text)
        showToast(`Copiados ${lowItems.length} productos al portapapeles.`)
        return
      }
    } catch {
      // Fallback para HTTP local
    }
    if (copyTextFallback(text)) {
      showToast(`Copiados ${lowItems.length} productos al portapapeles.`)
    } else {
      showToast('No se pudo copiar automáticamente desde este navegador.', 'error')
    }
  }

  function resetStockControls() {
    setStockSearch('')
    setStockCategory('Todos')
    setStockStatus('Todos')
    setStockSort('most_used')
  }

  function resetProdControls() {
    setProdSearch('')
    setProdFilterType('Todos')
    setProdStatus('Todos')
    setShowInactive(false)
    setProdSort('most_used')
  }

  function resetMovControls() {
    setMovSearch('')
    setMovFilterType('Todos')
    setMovCategory('Todos')
    setMovFilterProduct(null)
    setMovSort('newest')
  }

  function openProductHistory(p: ProductStock) {
    setMovFilterProduct({ id_stock: p.id_stock, name: p.name })
    setMovFilterType('Todos')
    setMovCategory('Todos')
    setMovSearch('')
    setMovSort('newest')
    setActiveTab('movimientos')
    setMobileMenuOpen(false)
  }

  function navigateTab(tab: ActiveTab) {
    setActiveTab(tab)
    setMobileMenuOpen(false)
  }

  const pageMeta: Record<ActiveTab, { title: string; subtitle: string }> = {
    stock: {
      title: 'Stock de cocina',
      subtitle: 'Arriba aparecen los productos más usados; filtra y ordena desde la barra superior.',
    },
    productos: {
      title: 'Productos',
      subtitle: 'Crea, edita o desactiva los productos del inventario sin perder su historial.',
    },
    movimientos: {
      title: 'Movimientos',
      subtitle: 'Registro de entradas, consumos, mermas, regalos y ajustes de inventario.',
    },
  }

  return (
    <div className="app-shell">
      {/* Cabecera para móvil */}
      <header className="mobile-topbar">
        <div className="mobile-topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menú"
          >
            <IconMenu />
          </button>
          <span className="mobile-title">ProductStock</span>
        </div>
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => void loadAll(false)}
          aria-label="Actualizar datos"
        >
          <IconRefresh spinning={refreshing} />
        </button>
      </header>

      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
      />

      {/* Menú lateral */}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <IconKitchenBrand />
          </div>
          <div className="brand-text">
            <span className="brand-title">ProductStock</span>
            <span className="brand-subtitle">Inventario de cocina</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navegación principal">
          <button
            type="button"
            className={`nav-item ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => navigateTab('stock')}
          >
            <IconBox />
            <span className="nav-label">Stock</span>
            {stats.low > 0 ? (
              <span className="nav-badge alert" title="Productos en stock bajo o agotados">
                {stats.low}
              </span>
            ) : (
              <span className="nav-badge">{stats.total}</span>
            )}
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'productos' ? 'active' : ''}`}
            onClick={() => navigateTab('productos')}
          >
            <IconTag />
            <span className="nav-label">Productos</span>
            <span className="nav-badge">{stats.total}</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'movimientos' ? 'active' : ''}`}
            onClick={() => navigateTab('movimientos')}
          >
            <IconHistory />
            <span className="nav-label">Movimientos</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="db-status">
            <span className={`status-dot ${health?.ok ? 'ok' : health === null ? '' : 'error'}`} />
            <div className="db-status-info">
              <span className="db-status-label">
                {health?.ok
                  ? `BD: ${health.db_name ?? 'productstock'}`
                  : health === null
                  ? 'Conectando...'
                  : 'Sin conexión a BD'}
              </span>
              {health?.db_time && (
                <span className="db-status-meta">Sync {formatTimeShort(health.db_time)}</span>
              )}
            </div>
          </div>

          <button
            type="button"
            className="sidebar-refresh-btn"
            onClick={() => void loadAll(false)}
            disabled={refreshing}
          >
            <IconRefresh spinning={refreshing} />
            <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </aside>

      {/* Zona principal */}
      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">{pageMeta[activeTab].title}</h1>
            <p className="page-subtitle">{pageMeta[activeTab].subtitle}</p>
          </div>

          <div className="header-actions">
            {activeTab === 'stock' && (
              <>
                {stats.low > 0 && (
                  <button type="button" className="btn btn-secondary" onClick={handleCopyShoppingList}>
                    <IconCopy />
                    <span>Copiar lista ({stats.low})</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setProductModalState({ open: true, product: null })}
                >
                  <IconPlus />
                  <span>Nuevo producto</span>
                </button>
              </>
            )}

            {activeTab === 'productos' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setProductModalState({ open: true, product: null })}
              >
                <IconPlus />
                <span>Nuevo producto</span>
              </button>
            )}

            {activeTab === 'movimientos' && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setMovementModalState({ open: true, idStock: null })}
                disabled={activeProducts.length === 0}
              >
                <IconPlus />
                <span>Registrar movimiento</span>
              </button>
            )}
          </div>
        </div>

        {loadError && (
          <div className="error-banner" role="alert">
            <span>Error al conectar con la API: {loadError}</span>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadAll(false)}>
              Reintentar
            </button>
          </div>
        )}

        {loading ? (
          <div className="loading-state">Cargando inventario de cocina...</div>
        ) : (
          <>
            {/* ========== SECCIÓN STOCK ========== */}
            {activeTab === 'stock' && (
              <>
                <div className="kpi-grid">
                  <button
                    type="button"
                    className={`kpi-card ${stockStatus === 'Todos' && stockCategory === 'Todos' ? 'active' : ''}`}
                    onClick={() => {
                      setStockStatus('Todos')
                      setStockCategory('Todos')
                    }}
                  >
                    <span className="kpi-label">Productos activos</span>
                    <span className="kpi-value">{stats.total}</span>
                  </button>

                  <button
                    type="button"
                    className={`kpi-card warn ${stockStatus === 'low' ? 'active' : ''}`}
                    onClick={() => setStockStatus('low')}
                  >
                    <span className="kpi-label">Stock bajo / Comprar</span>
                    <span className="kpi-value">{stats.low}</span>
                  </button>

                  <button
                    type="button"
                    className={`kpi-card danger ${stockStatus === 'out' ? 'active' : ''}`}
                    onClick={() => setStockStatus('out')}
                  >
                    <span className="kpi-label">Agotados</span>
                    <span className="kpi-value">{stats.out}</span>
                  </button>

                  <div className="kpi-card">
                    <span className="kpi-label">Fresco · Cong. · Est.</span>
                    <span className="kpi-value" style={{ fontSize: '1.35rem', paddingTop: 4 }}>
                      {stats.fresco} · {stats.congelado} · {stats.estanteria}
                    </span>
                  </div>
                </div>

                <div className="toolbar">
                  <div className="toolbar-row">
                    <div className="search-box">
                      <span className="search-icon">
                        <IconSearch />
                      </span>
                      <input
                        className="search-input"
                        type="search"
                        placeholder="Buscar producto, categoría o unidad..."
                        value={stockSearch}
                        onChange={(e) => setStockSearch(e.target.value)}
                      />
                      {stockSearch && (
                        <button
                          type="button"
                          className="search-clear"
                          onClick={() => setStockSearch('')}
                          aria-label="Limpiar búsqueda"
                        >
                          <IconX />
                        </button>
                      )}
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="stock-status-filter">
                        Estado
                      </label>
                      <select
                        id="stock-status-filter"
                        className="control-select"
                        value={stockStatus}
                        onChange={(e) => setStockStatus(e.target.value as StockStatusFilter)}
                      >
                        {STOCK_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="stock-sort">
                        Ordenar
                      </label>
                      <select
                        id="stock-sort"
                        className="control-select"
                        value={stockSort}
                        onChange={(e) => setStockSort(e.target.value as ProductSortOption)}
                      >
                        {PRODUCT_SORT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="view-toggle" role="group" aria-label="Tipo de vista">
                      <button
                        type="button"
                        className={stockView === 'grid' ? 'active' : ''}
                        onClick={() => setStockView('grid')}
                      >
                        <IconGrid />
                        <span>Tarjetas</span>
                      </button>
                      <button
                        type="button"
                        className={stockView === 'table' ? 'active' : ''}
                        onClick={() => setStockView('table')}
                      >
                        <IconList />
                        <span>Lista</span>
                      </button>
                    </div>
                  </div>

                  <div className="toolbar-meta-row">
                    <div className="chip-bar">
                      <button
                        type="button"
                        className={`chip ${stockCategory === 'Todos' ? 'active' : ''}`}
                        onClick={() => setStockCategory('Todos')}
                      >
                        Todas <span className="chip-count">{stats.total}</span>
                      </button>
                      {PRODUCT_TYPES.map((t) => {
                        const count =
                          t === 'Fresco'
                            ? stats.fresco
                            : t === 'Congelado'
                            ? stats.congelado
                            : stats.estanteria
                        return (
                          <button
                            key={t}
                            type="button"
                            className={`chip ${stockCategory === t ? 'active' : ''}`}
                            onClick={() => setStockCategory(t)}
                          >
                            {PRODUCT_TYPE_LABELS[t]} <span className="chip-count">{count}</span>
                          </button>
                        )
                      })}
                    </div>

                    <div className="toolbar-meta-right">
                      <span className="results-count">
                        {filteredStock.length} de {stats.total} productos
                      </span>
                      {hasCustomStockControls && (
                        <button
                          type="button"
                          className="reset-filters-btn"
                          onClick={resetStockControls}
                        >
                          <IconX />
                          <span>Restablecer</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {filteredStock.length === 0 ? (
                  <div className="empty-state">
                    <h3>No hay productos para mostrar</h3>
                    <p>
                      {activeProducts.length === 0
                        ? 'Empieza creando tu primer producto de cocina.'
                        : 'Prueba cambiando la categoría, el estado o el texto de búsqueda.'}
                    </p>
                    {activeProducts.length === 0 ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setProductModalState({ open: true, product: null })}
                      >
                        <IconPlus />
                        <span>Crear producto</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={resetStockControls}
                      >
                        Restablecer filtros
                      </button>
                    )}
                  </div>
                ) : stockView === 'grid' ? (
                  <div className="stock-grid">
                    {filteredStock.map((p) => {
                      const st = stockStatusInfo(p)
                      const step = getQuickStep(p.unit)
                      const isBusy = busyStockIds.has(p.id_stock)
                      return (
                        <article key={p.id} className={`stock-card ${st.cardClass}`}>
                          <div>
                            <div className="stock-card-top">
                              <div className="stock-badges">
                                <span className={categoryBadgeClass(p.type)}>
                                  {PRODUCT_TYPE_LABELS[p.type]}
                                </span>
                                <span className={st.badgeClass}>{st.label}</span>
                              </div>
                              <span
                                className={`mov-count-badge ${p.movement_count > 0 ? 'has-usage' : ''}`}
                                title="Total de movimientos registrados"
                              >
                                {p.movement_count} mov.
                              </span>
                            </div>
                            <h2 className="stock-name">{p.name}</h2>
                          </div>

                          <div className="stock-qty-row">
                            <button
                              type="button"
                              className="stock-qty-btn"
                              onClick={() => setMovementModalState({ open: true, idStock: p.id_stock })}
                              title="Pulsar para mover o ajustar cantidad"
                            >
                              <span className="stock-qty-value">{formatQty(p.quantity)}</span>
                              <span className="stock-qty-unit">{p.unit}</span>
                            </button>
                            <span className="stock-alert-meta">
                              Mín. {formatQty(p.quantity_alert)}
                            </span>
                          </div>

                          <div className="stock-bar-track" aria-hidden="true">
                            <div
                              className={`stock-bar-fill ${st.barClass}`}
                              style={{ width: `${st.barWidth}%` }}
                            />
                          </div>

                          <div className="stock-actions">
                            <button
                              type="button"
                              className="stepper-btn minus"
                              disabled={isBusy || p.quantity <= 0}
                              onClick={() => void handleQuickStep(p, 'minus')}
                              title={`Restar ${step} ${p.unit} (consumo)`}
                            >
                              −{step}
                            </button>
                            <button
                              type="button"
                              className="stepper-btn plus"
                              disabled={isBusy}
                              onClick={() => void handleQuickStep(p, 'plus')}
                              title={`Sumar ${step} ${p.unit} (compra)`}
                            >
                              +{step}
                            </button>
                            <button
                              type="button"
                              className="stepper-btn move"
                              disabled={isBusy}
                              onClick={() => setMovementModalState({ open: true, idStock: p.id_stock })}
                            >
                              Mover
                            </button>
                          </div>

                          <div className="stock-card-footer">
                            <span>Act. {formatDateTime(p.update_date)}</span>
                            <button
                              type="button"
                              className="link-btn"
                              onClick={() => openProductHistory(p)}
                            >
                              <IconHistory />
                              <span>Historial</span>
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                ) : (
                  <div className="table-card">
                    <div className="table-scroll">
                      <table className="data-table data-table-stock-list">
                        <thead>
                          <tr>
                            <th>Producto</th>
                            <th>Categoría</th>
                            <th>Stock</th>
                            <th>Mov.</th>
                            <th>Estado</th>
                            <th style={{ textAlign: 'right' }}>Acciones rápidas</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredStock.map((p) => {
                            const st = stockStatusInfo(p)
                            const isBusy = busyStockIds.has(p.id_stock)
                            return (
                              <tr key={p.id}>
                                <td className="cell-strong">{p.name}</td>
                                <td>
                                  <span className={categoryBadgeClass(p.type)}>
                                    {PRODUCT_TYPE_LABELS[p.type]}
                                  </span>
                                </td>
                                <td className="cell-num">
                                  <strong>{formatQty(p.quantity)}</strong> {p.unit}
                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    Mín. {formatQty(p.quantity_alert)}
                                  </div>
                                </td>
                                <td className="cell-num">
                                  <span
                                    className={`mov-count-badge ${p.movement_count > 0 ? 'has-usage' : ''}`}
                                  >
                                    {p.movement_count}
                                  </span>
                                </td>
                                <td>
                                  <span className={st.badgeClass}>{st.label}</span>
                                </td>
                                <td>
                                  <div className="row-actions list-actions">
                                    <div className="list-step-pair">
                                      <button
                                        type="button"
                                        className="list-step-btn minus-lg"
                                        disabled={isBusy || p.quantity <= 0}
                                        onClick={() => void handleQuickStep(p, 'minus', 1)}
                                        title={`Restar 1 ${p.unit} (consumo)`}
                                      >
                                        −1
                                      </button>
                                      <button
                                        type="button"
                                        className="list-step-btn minus-sm"
                                        disabled={isBusy || p.quantity <= 0}
                                        onClick={() => void handleQuickStep(p, 'minus', 0.5)}
                                        title={`Restar 0.5 ${p.unit} (consumo)`}
                                      >
                                        −0.5
                                      </button>
                                    </div>
                                    <div className="list-step-pair">
                                      <button
                                        type="button"
                                        className="list-step-btn plus-sm"
                                        disabled={isBusy}
                                        onClick={() => void handleQuickStep(p, 'plus', 0.5)}
                                        title={`Sumar 0.5 ${p.unit} (compra)`}
                                      >
                                        +0.5
                                      </button>
                                      <button
                                        type="button"
                                        className="list-step-btn plus-lg"
                                        disabled={isBusy}
                                        onClick={() => void handleQuickStep(p, 'plus', 1)}
                                        title={`Sumar 1 ${p.unit} (compra)`}
                                      >
                                        +1
                                      </button>
                                    </div>
                                    <button
                                      type="button"
                                      className="list-step-btn move"
                                      disabled={isBusy}
                                      onClick={() =>
                                        setMovementModalState({ open: true, idStock: p.id_stock })
                                      }
                                    >
                                      Mover
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ========== SECCIÓN PRODUCTOS ========== */}
            {activeTab === 'productos' && (
              <>
                <div className="toolbar">
                  <div className="toolbar-row">
                    <div className="search-box">
                      <span className="search-icon">
                        <IconSearch />
                      </span>
                      <input
                        className="search-input"
                        type="search"
                        placeholder="Buscar por nombre o unidad..."
                        value={prodSearch}
                        onChange={(e) => setProdSearch(e.target.value)}
                      />
                      {prodSearch && (
                        <button
                          type="button"
                          className="search-clear"
                          onClick={() => setProdSearch('')}
                          aria-label="Limpiar búsqueda"
                        >
                          <IconX />
                        </button>
                      )}
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="prod-status-filter">
                        Stock
                      </label>
                      <select
                        id="prod-status-filter"
                        className="control-select"
                        value={prodStatus}
                        onChange={(e) => setProdStatus(e.target.value as StockStatusFilter)}
                      >
                        {STOCK_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="prod-sort">
                        Ordenar
                      </label>
                      <select
                        id="prod-sort"
                        className="control-select"
                        value={prodSort}
                        onChange={(e) => setProdSort(e.target.value as ProductSortOption)}
                      >
                        {PRODUCT_SORT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="toggle-label">
                      <input
                        type="checkbox"
                        checked={showInactive}
                        onChange={(e) => setShowInactive(e.target.checked)}
                      />
                      <span>Mostrar inactivos</span>
                    </label>
                  </div>

                  <div className="toolbar-meta-row">
                    <div className="chip-bar">
                      <button
                        type="button"
                        className={`chip ${prodFilterType === 'Todos' ? 'active' : ''}`}
                        onClick={() => setProdFilterType('Todos')}
                      >
                        Todas
                      </button>
                      {PRODUCT_TYPES.map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`chip ${prodFilterType === t ? 'active' : ''}`}
                          onClick={() => setProdFilterType(t)}
                        >
                          {PRODUCT_TYPE_LABELS[t]}
                        </button>
                      ))}
                    </div>

                    <div className="toolbar-meta-right">
                      <span className="results-count">
                        {filteredProducts.length} de {showInactive ? products.length : stats.total} productos
                      </span>
                      {hasCustomProdControls && (
                        <button
                          type="button"
                          className="reset-filters-btn"
                          onClick={resetProdControls}
                        >
                          <IconX />
                          <span>Restablecer</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {filteredProducts.length === 0 ? (
                  <div className="empty-state">
                    <h3>No se encontraron productos</h3>
                    <p>Añade un nuevo producto o restablece los filtros activos.</p>
                    {products.length === 0 ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setProductModalState({ open: true, product: null })}
                      >
                        <IconPlus />
                        <span>Nuevo producto</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={resetProdControls}
                      >
                        Restablecer filtros
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="table-card">
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Producto</th>
                            <th>Categoría</th>
                            <th>Unidad</th>
                            <th>Stock actual</th>
                            <th>Alerta ≤</th>
                            <th>Mov.</th>
                            <th>Estado</th>
                            <th style={{ textAlign: 'right' }}>Acciones</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((p) => {
                            const isBusy = busyProductIds.has(p.id)
                            return (
                              <tr key={p.id} className={p.active ? '' : 'row-inactive'}>
                                <td className="cell-strong">{p.name}</td>
                                <td>
                                  <span className={categoryBadgeClass(p.type)}>
                                    {PRODUCT_TYPE_LABELS[p.type]}
                                  </span>
                                </td>
                                <td>{p.unit}</td>
                                <td className="cell-num">
                                  <strong>{formatQty(p.quantity)}</strong> {p.unit}
                                </td>
                                <td className="cell-num">
                                  {formatQty(p.quantity_alert)} {p.unit}
                                </td>
                                <td className="cell-num">
                                  <span
                                    className={`mov-count-badge ${p.movement_count > 0 ? 'has-usage' : ''}`}
                                  >
                                    {p.movement_count}
                                  </span>
                                </td>
                                <td>
                                  <span className={p.active ? 'badge badge-ok' : 'badge badge-inactive'}>
                                    {p.active ? 'Activo' : 'Inactivo'}
                                  </span>
                                </td>
                                <td>
                                  <div className="row-actions">
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => setProductModalState({ open: true, product: p })}
                                      disabled={isBusy}
                                    >
                                      <IconEdit />
                                      <span>Editar</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-secondary btn-sm"
                                      onClick={() => openProductHistory(p)}
                                      title="Ver movimientos"
                                    >
                                      <IconHistory />
                                    </button>
                                    <button
                                      type="button"
                                      className={`btn btn-sm ${p.active ? 'btn-danger' : 'btn-primary'}`}
                                      onClick={() => void handleToggleActive(p)}
                                      disabled={isBusy}
                                    >
                                      {p.active ? 'Desactivar' : 'Reactivar'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* ========== SECCIÓN MOVIMIENTOS ========== */}
            {activeTab === 'movimientos' && (
              <>
                <div className="toolbar">
                  <div className="toolbar-row">
                    <div className="search-box">
                      <span className="search-icon">
                        <IconSearch />
                      </span>
                      <input
                        className="search-input"
                        type="search"
                        placeholder="Buscar por producto o nota..."
                        value={movSearch}
                        onChange={(e) => setMovSearch(e.target.value)}
                      />
                      {movSearch && (
                        <button
                          type="button"
                          className="search-clear"
                          onClick={() => setMovSearch('')}
                          aria-label="Limpiar búsqueda"
                        >
                          <IconX />
                        </button>
                      )}
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="mov-cat-filter">
                        Categoría
                      </label>
                      <select
                        id="mov-cat-filter"
                        className="control-select"
                        value={movCategory}
                        onChange={(e) => setMovCategory(e.target.value as 'Todos' | ProductType)}
                      >
                        <option value="Todos">Todas</option>
                        {PRODUCT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {PRODUCT_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="control-select-wrap">
                      <label className="control-select-label" htmlFor="mov-sort">
                        Ordenar
                      </label>
                      <select
                        id="mov-sort"
                        className="control-select"
                        value={movSort}
                        onChange={(e) => setMovSort(e.target.value as MovementSortOption)}
                      >
                        {MOVEMENT_SORT_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {movFilterProduct && (
                      <span className="active-filter-pill">
                        <span>Producto: {movFilterProduct.name}</span>
                        <button
                          type="button"
                          onClick={() => setMovFilterProduct(null)}
                          aria-label="Quitar filtro de producto"
                        >
                          <IconX />
                        </button>
                      </span>
                    )}
                  </div>

                  <div className="toolbar-meta-row">
                    <div className="chip-bar">
                      <button
                        type="button"
                        className={`chip ${movFilterType === 'Todos' ? 'active' : ''}`}
                        onClick={() => setMovFilterType('Todos')}
                      >
                        Todos
                      </button>
                      {(Object.keys(MOVEMENT_TYPE_META) as MovementType[]).map((t) => (
                        <button
                          key={t}
                          type="button"
                          className={`chip ${movFilterType === t ? 'active' : ''}`}
                          onClick={() => setMovFilterType(t)}
                        >
                          {MOVEMENT_TYPE_META[t].shortLabel}
                        </button>
                      ))}
                    </div>

                    <div className="toolbar-meta-right">
                      <span className="results-count">
                        {filteredMovements.length} de {movements.length} movimientos
                      </span>
                      {hasCustomMovControls && (
                        <button
                          type="button"
                          className="reset-filters-btn"
                          onClick={resetMovControls}
                        >
                          <IconX />
                          <span>Restablecer</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {filteredMovements.length === 0 ? (
                  <div className="empty-state">
                    <h3>Sin movimientos registrados</h3>
                    <p>
                      Los ajustes rápidos de Stock y los registros manuales aparecerán aquí con fecha y hora.
                    </p>
                    {hasCustomMovControls ? (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={resetMovControls}
                      >
                        Restablecer filtros
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => setMovementModalState({ open: true, idStock: null })}
                        disabled={activeProducts.length === 0}
                      >
                        <IconPlus />
                        <span>Registrar movimiento</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="table-card">
                    <div className="table-scroll">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Fecha</th>
                            <th>Producto</th>
                            <th>Tipo</th>
                            <th>Cantidad</th>
                            <th>Notas</th>
                            <th style={{ textAlign: 'right' }}>Acción</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredMovements.map((m) => {
                            const meta = MOVEMENT_TYPE_META[m.type]
                            const isConfirming = confirmUndoId === m.id
                            const isBusy = busyMovIds.has(m.id)
                            return (
                              <tr key={m.id}>
                                <td className="cell-num">{formatDateTime(m.date)}</td>
                                <td>
                                  <div className="cell-strong">{m.product_name}</div>
                                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                                    {PRODUCT_TYPE_LABELS[m.product_type]}
                                  </div>
                                </td>
                                <td>
                                  <span className={`badge badge-${meta.tone}`}>{meta.label}</span>
                                </td>
                                <td className="cell-num">
                                  <span className={`qty-delta ${m.quantity > 0 ? 'pos' : 'neg'}`}>
                                    {formatSignedQty(m.quantity)} {m.product_unit}
                                  </span>
                                </td>
                                <td style={{ color: m.notes ? 'var(--text)' : 'var(--text-muted)' }}>
                                  {m.notes || '—'}
                                </td>
                                <td>
                                  <div className="row-actions">
                                    {isConfirming ? (
                                      <>
                                        <button
                                          type="button"
                                          className="btn btn-secondary btn-sm"
                                          onClick={() => setConfirmUndoId(null)}
                                          disabled={isBusy}
                                        >
                                          Cancelar
                                        </button>
                                        <button
                                          type="button"
                                          className="btn btn-danger-solid btn-sm"
                                          onClick={() => void handleUndoMovement(m.id)}
                                          disabled={isBusy}
                                        >
                                          {isBusy ? '...' : 'Confirmar'}
                                        </button>
                                      </>
                                    ) : (
                                      <button
                                        type="button"
                                        className="btn btn-danger btn-sm"
                                        onClick={() => setConfirmUndoId(m.id)}
                                        disabled={isBusy}
                                      >
                                        Deshacer
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>

      {/* Modales */}
      {productModalState.open && (
        <ProductModal
          product={productModalState.product}
          onClose={() => setProductModalState({ open: false, product: null })}
          onSaved={(saved, isNew) => {
            setProducts((prev) =>
              isNew ? [...prev, saved] : prev.map((p) => (p.id === saved.id ? saved : p))
            )
            if (isNew && saved.quantity > 0) {
              void getMovimientos({ limit: 150 })
                .then(setMovements)
                .catch(() => {})
            }
            setProductModalState({ open: false, product: null })
            showToast(
              isNew ? `Producto "${saved.name}" creado.` : `Producto "${saved.name}" actualizado.`
            )
          }}
        />
      )}

      {movementModalState.open && (
        <MovementModal
          products={activeProducts}
          initialProductIdStock={movementModalState.idStock}
          onClose={() => setMovementModalState({ open: false, idStock: null })}
          onCompleted={(res) => {
            patchLocalStock(res.stock)
            if (res.movement) {
              const createdMov = res.movement
              setMovements((prev) => [createdMov, ...prev].slice(0, 150))
            }
            setMovementModalState({ open: false, idStock: null })
            showToast(res.toastMessage, 'info', res.movement?.id)
          }}
        />
      )}

      {/* Notificación flotante */}
      {toast && (
        <div className="toast-container" role="status" aria-live="polite">
          <div className={`toast ${toast.tone === 'error' ? 'error' : ''}`}>
            <span>{toast.message}</span>
            <div className="toast-actions">
              {toast.undoMovementId !== undefined && (
                <button
                  type="button"
                  className="toast-undo"
                  onClick={() => {
                    const id = toast.undoMovementId
                    dismissToast()
                    if (id !== undefined) void handleUndoMovement(id)
                  }}
                >
                  Deshacer
                </button>
              )}
              <button
                type="button"
                className="toast-close"
                onClick={dismissToast}
                aria-label="Cerrar aviso"
              >
                <IconX />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}