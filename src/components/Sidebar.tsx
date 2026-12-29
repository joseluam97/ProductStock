import type { ActiveTab, HealthResponse } from '../types'
import { formatTimeShort } from '../types'
import {
  IconBox,
  IconHistory,
  IconKitchenBrand,
  IconMenu,
  IconRefresh,
  IconTag,
} from './Icons'

interface SidebarProps {
  activeTab: ActiveTab
  mobileMenuOpen: boolean
  onOpenMobileMenu: () => void
  onCloseMobileMenu: () => void
  onNavigate: (tab: ActiveTab) => void
  totalActive: number
  lowCount: number
  health: HealthResponse | null
  refreshing: boolean
  onRefresh: () => void
}

export function Sidebar({
  activeTab,
  mobileMenuOpen,
  onOpenMobileMenu,
  onCloseMobileMenu,
  onNavigate,
  totalActive,
  lowCount,
  health,
  refreshing,
  onRefresh,
}: SidebarProps) {
  return (
    <>
      {/* Cabecera para móvil */}
      <header className="mobile-topbar">
        <div className="mobile-topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú"
          >
            <IconMenu />
          </button>
          <span className="mobile-title">ProductStock</span>
        </div>
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={onRefresh}
          aria-label="Actualizar datos"
        >
          <IconRefresh spinning={refreshing} />
        </button>
      </header>

      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'open' : ''}`}
        onClick={onCloseMobileMenu}
      />

      {/* Menú lateral */}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <IconKitchenBrand />
          </div>
          <div className="brand-text">
            <span className="brand-title">Product Stock</span>
            <span className="brand-subtitle">Inventario de productos</span>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navegación principal">
          <button
            type="button"
            className={`nav-item ${activeTab === 'stock' ? 'active' : ''}`}
            onClick={() => onNavigate('stock')}
          >
            <IconBox />
            <span className="nav-label">Stock</span>
            {lowCount > 0 ? (
              <span className="nav-badge alert" title="Productos en stock bajo o agotados">
                {lowCount}
              </span>
            ) : (
              <span className="nav-badge">{totalActive}</span>
            )}
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'productos' ? 'active' : ''}`}
            onClick={() => onNavigate('productos')}
          >
            <IconTag />
            <span className="nav-label">Productos</span>
            <span className="nav-badge">{totalActive}</span>
          </button>

          <button
            type="button"
            className={`nav-item ${activeTab === 'movimientos' ? 'active' : ''}`}
            onClick={() => onNavigate('movimientos')}
          >
            <IconHistory />
            <span className="nav-label">Movimientos</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className="db-status">
            <span
              className={`status-dot ${health?.ok ? 'ok' : health === null ? '' : 'error'}`}
            />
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
            onClick={onRefresh}
            disabled={refreshing}
          >
            <IconRefresh spinning={refreshing} />
            <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </aside>
    </>
  )
}