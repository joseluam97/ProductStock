import type { ProductStock } from '../types'
import { PRODUCT_TYPE_LABELS, formatDateTime, formatQty, getQuickStep } from '../types'
import { IconHistory } from './Icons'
import { categoryBadgeClass, stockStatusInfo } from './stockHelpers'

interface StockCardProps {
  product: ProductStock
  isBusy: boolean
  onQuickStep: (product: ProductStock, direction: 'minus' | 'plus') => void
  onOpenMoveModal: (idStock: number) => void
  onOpenHistory: (product: ProductStock) => void
}

export function StockCard({
  product,
  isBusy,
  onQuickStep,
  onOpenMoveModal,
  onOpenHistory,
}: StockCardProps) {
  const st = stockStatusInfo(product)
  const step = getQuickStep(product.unit)

  return (
    <article className={`stock-card ${st.cardClass}`}>
      <div>
        <div className="stock-card-top">
          <div className="stock-badges">
            <span className={categoryBadgeClass(product.type)}>
              {PRODUCT_TYPE_LABELS[product.type]}
            </span>
            <span className={st.badgeClass}>{st.label}</span>
          </div>
          <span
            className={`mov-count-badge ${product.movement_count > 0 ? 'has-usage' : ''}`}
            title="Total de movimientos registrados"
          >
            {product.movement_count} mov.
          </span>
        </div>
        <h2 className="stock-name">{product.name}</h2>
      </div>

      <div className="stock-qty-row">
        <button
          type="button"
          className="stock-qty-btn"
          onClick={() => onOpenMoveModal(product.id_stock)}
          title="Pulsar para mover o ajustar cantidad"
        >
          <span className="stock-qty-value">{formatQty(product.quantity)}</span>
          <span className="stock-qty-unit">{product.unit}</span>
        </button>
        <span className="stock-alert-meta">Mín. {formatQty(product.quantity_alert)}</span>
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
          disabled={isBusy || product.quantity <= 0}
          onClick={() => onQuickStep(product, 'minus')}
          title={`Restar ${step} ${product.unit} (consumo)`}
        >
          −{step}
        </button>
        <button
          type="button"
          className="stepper-btn plus"
          disabled={isBusy}
          onClick={() => onQuickStep(product, 'plus')}
          title={`Sumar ${step} ${product.unit} (compra)`}
        >
          +{step}
        </button>
        <button
          type="button"
          className="stepper-btn move"
          disabled={isBusy}
          onClick={() => onOpenMoveModal(product.id_stock)}
        >
          Mover
        </button>
      </div>

      <div className="stock-card-footer">
        <span>Act. {formatDateTime(product.update_date)}</span>
        <button type="button" className="link-btn" onClick={() => onOpenHistory(product)}>
          <IconHistory />
          <span>Historial</span>
        </button>
      </div>
    </article>
  )
}