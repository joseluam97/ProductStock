import { useMemo, useState } from 'react'
import { IconPlus, IconSearch, IconX } from '../components/Icons'
import type { Movement, MovementSortOption, MovementType, ProductType } from '../types'
import {
  MOVEMENT_SORT_OPTIONS,
  MOVEMENT_TYPE_META,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  compareNamesEs,
  formatDateTime,
  formatSignedQty,
} from '../types'

export interface MovementProductFilter {
  id_stock: number
  name: string
}

interface MovementsPageProps {
  movements: Movement[]
  hasActiveProducts: boolean
  search: string
  onSearchChange: (value: string) => void
  filterType: 'Todos' | MovementType
  onFilterTypeChange: (value: 'Todos' | MovementType) => void
  category: 'Todos' | ProductType
  onCategoryChange: (value: 'Todos' | ProductType) => void
  sort: MovementSortOption
  onSortChange: (value: MovementSortOption) => void
  filterProduct: MovementProductFilter | null
  onClearFilterProduct: () => void
  onResetFilters: () => void
  busyMovIds: Set<number>
  onUndoMovement: (movId: number) => Promise<boolean>
  onOpenCreateMovement: () => void
}

export function MovementsPage({
  movements,
  hasActiveProducts,
  search,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  category,
  onCategoryChange,
  sort,
  onSortChange,
  filterProduct,
  onClearFilterProduct,
  onResetFilters,
  busyMovIds,
  onUndoMovement,
  onOpenCreateMovement,
}: MovementsPageProps) {
  const [confirmUndoId, setConfirmUndoId] = useState<number | null>(null)

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = movements.filter((m) => {
      if (filterProduct && m.id_stock !== filterProduct.id_stock) return false
      if (filterType !== 'Todos' && m.type !== filterType) return false
      if (category !== 'Todos' && m.product_type !== category) return false
      if (q) {
        const hitName = m.product_name.toLowerCase().includes(q)
        const hitNotes = (m.notes ?? '').toLowerCase().includes(q)
        if (!hitName && !hitNotes) return false
      }
      return true
    })

    return [...filtered].sort((a, b) => {
      switch (sort) {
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
  }, [movements, filterProduct, filterType, category, search, sort])

  const hasCustomControls =
    search.trim() !== '' ||
    filterType !== 'Todos' ||
    category !== 'Todos' ||
    filterProduct !== null ||
    sort !== 'newest'

  return (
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
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            {search && (
              <button
                type="button"
                className="search-clear"
                onClick={() => onSearchChange('')}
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
              value={category}
              onChange={(e) => onCategoryChange(e.target.value as 'Todos' | ProductType)}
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
              value={sort}
              onChange={(e) => onSortChange(e.target.value as MovementSortOption)}
            >
              {MOVEMENT_SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {filterProduct && (
            <span className="active-filter-pill">
              <span>Producto: {filterProduct.name}</span>
              <button
                type="button"
                onClick={onClearFilterProduct}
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
              className={`chip ${filterType === 'Todos' ? 'active' : ''}`}
              onClick={() => onFilterTypeChange('Todos')}
            >
              Todos
            </button>
            {(Object.keys(MOVEMENT_TYPE_META) as MovementType[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${filterType === t ? 'active' : ''}`}
                onClick={() => onFilterTypeChange(t)}
              >
                {MOVEMENT_TYPE_META[t].shortLabel}
              </button>
            ))}
          </div>

          <div className="toolbar-meta-right">
            <span className="results-count">
              {filteredMovements.length} de {movements.length} movimientos
            </span>
            {hasCustomControls && (
              <button type="button" className="reset-filters-btn" onClick={onResetFilters}>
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
          {hasCustomControls ? (
            <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
              Restablecer filtros
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={onOpenCreateMovement}
              disabled={!hasActiveProducts}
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
                                onClick={() => {
                                  void onUndoMovement(m.id).then((ok) => {
                                    if (ok) setConfirmUndoId(null)
                                  })
                                }}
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
  )
}