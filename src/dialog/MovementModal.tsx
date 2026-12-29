import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { adjustExactStock, createMovimiento } from '../api'
import type { StockSnapshot } from '../api'
import { IconX } from '../components/Icons'
import type { Movement, MovementType, ProductStock, StockActionMode } from '../types'
import {
  MOVEMENT_TYPE_META,
  PRODUCT_TYPE_LABELS,
  formatQty,
  formatSignedQty,
  getPresetQuantities,
  getQuickStep,
  parseDecimalInput,
} from '../types'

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

export function MovementModal({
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