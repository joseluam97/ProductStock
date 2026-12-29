import { useMemo } from 'react'
import { IconEdit, IconHistory, IconPlus, IconSearch, IconX } from '../components/Icons'
import { categoryBadgeClass, matchesStockStatus } from '../components/stockHelpers'
import type {
  ProductSortOption,
  ProductStock,
  ProductType,
  StockStatusFilter,
} from '../types'
import {
  PRODUCT_SORT_OPTIONS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS,
  STOCK_STATUS_OPTIONS,
  formatQty,
  sortProducts,
} from '../types'

interface ProductsPageProps {
  products: ProductStock[]
  totalActive: number
  search: string
  onSearchChange: (value: string) => void
  filterType: 'Todos' | ProductType
  onFilterTypeChange: (value: 'Todos' | ProductType) => void
  status: StockStatusFilter
  onStatusChange: (value: StockStatusFilter) => void
  sort: ProductSortOption
  onSortChange: (value: ProductSortOption) => void
  showInactive: boolean
  onShowInactiveChange: (value: boolean) => void
  onResetFilters: () => void
  busyProductIds: Set<number>
  onOpenCreateProduct: () => void
  onOpenEditProduct: (product: ProductStock) => void
  onOpenHistory: (product: ProductStock) => void
  onToggleActive: (product: ProductStock) => void
}

export function ProductsPage({
  products,
  totalActive,
  search,
  onSearchChange,
  filterType,
  onFilterTypeChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  showInactive,
  onShowInactiveChange,
  onResetFilters,
  busyProductIds,
  onOpenCreateProduct,
  onOpenEditProduct,
  onOpenHistory,
  onToggleActive,
}: ProductsPageProps) {
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = products.filter((p) => {
      if (!showInactive && !p.active) return false
      if (!matchesStockStatus(p, status)) return false
      if (filterType !== 'Todos' && p.type !== filterType) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.unit.toLowerCase().includes(q)) return false
      return true
    })
    return sortProducts(filtered, sort, true)
  }, [products, showInactive, status, filterType, search, sort])

  const hasCustomControls =
    search.trim() !== '' ||
    filterType !== 'Todos' ||
    status !== 'Todos' ||
    showInactive ||
    sort !== 'most_used'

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
              placeholder="Buscar por nombre o unidad..."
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
            <label className="control-select-label" htmlFor="prod-status-filter">
              Stock
            </label>
            <select
              id="prod-status-filter"
              className="control-select"
              value={status}
              onChange={(e) => onStatusChange(e.target.value as StockStatusFilter)}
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
              value={sort}
              onChange={(e) => onSortChange(e.target.value as ProductSortOption)}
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
              onChange={(e) => onShowInactiveChange(e.target.checked)}
            />
            <span>Mostrar inactivos</span>
          </label>
        </div>

        <div className="toolbar-meta-row">
          <div className="chip-bar">
            <button
              type="button"
              className={`chip ${filterType === 'Todos' ? 'active' : ''}`}
              onClick={() => onFilterTypeChange('Todos')}
            >
              Todas
            </button>
            {PRODUCT_TYPES.map((t) => (
              <button
                key={t}
                type="button"
                className={`chip ${filterType === t ? 'active' : ''}`}
                onClick={() => onFilterTypeChange(t)}
              >
                {PRODUCT_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          <div className="toolbar-meta-right">
            <span className="results-count">
              {filteredProducts.length} de {showInactive ? products.length : totalActive} productos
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

      {filteredProducts.length === 0 ? (
        <div className="empty-state">
          <h3>No se encontraron productos</h3>
          <p>Añade un nuevo producto o restablece los filtros activos.</p>
          {products.length === 0 ? (
            <button type="button" className="btn btn-primary" onClick={onOpenCreateProduct}>
              <IconPlus />
              <span>Nuevo producto</span>
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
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
                            onClick={() => onOpenEditProduct(p)}
                            disabled={isBusy}
                          >
                            <IconEdit />
                            <span>Editar</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenHistory(p)}
                            title="Ver movimientos"
                          >
                            <IconHistory />
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${p.active ? 'btn-danger' : 'btn-primary'}`}
                            onClick={() => onToggleActive(p)}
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
  )
}