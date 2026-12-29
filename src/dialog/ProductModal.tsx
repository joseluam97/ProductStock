import { useState } from 'react'
import type { FormEvent } from 'react'
import { createProducto, updateProducto } from '../api'
import { IconX } from '../components/Icons'
import type { ProductStock, ProductType } from '../types'
import {
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  UNIT_SUGGESTIONS,
  formatQty,
  parseDecimalInput,
} from '../types'

interface ProductModalProps {
  product: ProductStock | null
  onClose: () => void
  onSaved: (saved: ProductStock, isNew: boolean) => void
}

export function ProductModal({ product, onClose, onSaved }: ProductModalProps) {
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
              . Para corregirlo, usa <strong>Mover → Ajuste</strong> en la pestaña Stock y así
              queda registrado en Movimientos.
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