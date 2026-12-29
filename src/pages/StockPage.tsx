import { useMemo } from 'react'
import { IconGrid, IconList, IconPlus, IconSearch, IconX } from '../components/Icons'
import { StockCard } from '../components/StockCard'
import {
  categoryBadgeClass,
  matchesStockStatus,
  stockStatusInfo,
} from '../components/stockHelpers'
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

export interface StockStats {
  total: number
  low: number
  out: number
  fresco: number
  congelado: number
  estanteria: number
}

interface StockPageProps {
  activeProducts: ProductStock[]
  stats: StockStats
  search: string
  onSearchChange: (value: string) => void
  category: 'Todos' | ProductType
  onCategoryChange: (value: 'Todos' | ProductType) => void
  status: StockStatusFilter
  onStatusChange: (value: StockStatusFilter) => void
  sort: ProductSortOption
  onSortChange: (value: ProductSortOption) => void
  view: 'grid' | 'table'
  onViewChange: (value: 'grid' | 'table') => void
  onResetFilters: () => void
  busyStockIds: Set<number>
  onQuickStep: (product: ProductStock, direction: 'minus' | 'plus', customStep?: number) => void
  onOpenMoveModal: (idStock: number) => void
  onOpenHistory: (product: ProductStock) => void
  onOpenCreateProduct: () => void
}

export function StockPage({
  activeProducts,
  stats,
  search,
  onSearchChange,
  category,
  onCategoryChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  view,
  onViewChange,
  onResetFilters,
  busyStockIds,
  onQuickStep,
  onOpenMoveModal,
  onOpenHistory,
  onOpenCreateProduct,
}: StockPageProps) {
  const filteredStock = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = activeProducts.filter((p) => {
      if (!matchesStockStatus(p, status)) return false
      if (category !== 'Todos' && p.type !== category) return false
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
    return sortProducts(filtered, sort, false)
  }, [activeProducts, status, category, search, sort])

  const hasCustomControls =
    search.trim() !== '' || category !== 'Todos' || status !== 'Todos' || sort !== 'most_used'

  return (
    <>
      <div className="kpi-grid">
        <button
          type="button"
          className={`kpi-card ${status === 'Todos' && category === 'Todos' ? 'active' : ''}`}
          onClick={() => {
            onStatusChange('Todos')
            onCategoryChange('Todos')
          }}
        >
          <span className="kpi-label">Productos activos</span>
          <span className="kpi-value">{stats.total}</span>
        </button>

        <button
          type="button"
          className={`kpi-card warn ${status === 'low' ? 'active' : ''}`}
          onClick={() => onStatusChange('low')}
        >
          <span className="kpi-label">Stock bajo / Comprar</span>
          <span className="kpi-value">{stats.low}</span>
        </button>

        <button
          type="button"
          className={`kpi-card danger ${status === 'out' ? 'active' : ''}`}
          onClick={() => onStatusChange('out')}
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
            <label className="control-select-label" htmlFor="stock-status-filter">
              Estado
            </label>
            <select
              id="stock-status-filter"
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
            <label className="control-select-label" htmlFor="stock-sort">
              Ordenar
            </label>
            <select
              id="stock-sort"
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

          <div className="view-toggle" role="group" aria-label="Tipo de vista">
            <button
              type="button"
              className={view === 'grid' ? 'active' : ''}
              onClick={() => onViewChange('grid')}
            >
              <IconGrid />
              <span>Tarjetas</span>
            </button>
            <button
              type="button"
              className={view === 'table' ? 'active' : ''}
              onClick={() => onViewChange('table')}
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
              className={`chip ${category === 'Todos' ? 'active' : ''}`}
              onClick={() => onCategoryChange('Todos')}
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
                  className={`chip ${category === t ? 'active' : ''}`}
                  onClick={() => onCategoryChange(t)}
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
            {hasCustomControls && (
              <button type="button" className="reset-filters-btn" onClick={onResetFilters}>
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
            <button type="button" className="btn btn-primary" onClick={onOpenCreateProduct}>
              <IconPlus />
              <span>Crear producto</span>
            </button>
          ) : (
            <button type="button" className="btn btn-secondary" onClick={onResetFilters}>
              Restablecer filtros
            </button>
          )}
        </div>
      ) : view === 'grid' ? (
        <div className="stock-grid">
          {filteredStock.map((p) => (
            <StockCard
              key={p.id}
              product={p}
              isBusy={busyStockIds.has(p.id_stock)}
              onQuickStep={onQuickStep}
              onOpenMoveModal={onOpenMoveModal}
              onOpenHistory={onOpenHistory}
            />
          ))}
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
                              onClick={() => onQuickStep(p, 'minus', 1)}
                              title={`Restar 1 ${p.unit} (consumo)`}
                            >
                              −1
                            </button>
                            <button
                              type="button"
                              className="list-step-btn minus-sm"
                              disabled={isBusy || p.quantity <= 0}
                              onClick={() => onQuickStep(p, 'minus', 0.5)}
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
                              onClick={() => onQuickStep(p, 'plus', 0.5)}
                              title={`Sumar 0.5 ${p.unit} (compra)`}
                            >
                              +0.5
                            </button>
                            <button
                              type="button"
                              className="list-step-btn plus-lg"
                              disabled={isBusy}
                              onClick={() => onQuickStep(p, 'plus', 1)}
                              title={`Sumar 1 ${p.unit} (compra)`}
                            >
                              +1
                            </button>
                          </div>
                          <button
                            type="button"
                            className="list-step-btn move"
                            disabled={isBusy}
                            onClick={() => onOpenMoveModal(p.id_stock)}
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
  )
}