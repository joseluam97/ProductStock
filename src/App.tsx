import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  createMovimiento,
  deleteMovimiento,
  getHealth,
  getMovimientos,
  getProductos,
  updateProducto,
} from './api'
import type { StockSnapshot } from './api'
import { IconCopy, IconPlus } from './components/Icons'
import { Sidebar } from './components/Sidebar'
import { copyTextFallback } from './components/stockHelpers'
import { Toast } from './components/Toast'
import type { ToastState } from './components/Toast'
import { MovementModal } from './dialog/MovementModal'
import { ProductModal } from './dialog/ProductModal'
import { MovementsPage } from './pages/MovementsPage'
import type { MovementProductFilter } from './pages/MovementsPage'
import { ProductsPage } from './pages/ProductsPage'
import { StockPage } from './pages/StockPage'
import type { StockStats } from './pages/StockPage'
import type {
  ActiveTab,
  HealthResponse,
  Movement,
  MovementSortOption,
  MovementType,
  ProductSortOption,
  ProductStock,
  ProductType,
  StockStatusFilter,
} from './types'
import {
  MOVEMENT_TYPE_META,
  formatQty,
  formatSignedQty,
  getQuickStep,
  sortProducts,
} from './types'

const PAGE_META: Record<ActiveTab, { title: string; subtitle: string }> = {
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

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('stock')
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [products, setProducts] = useState<ProductStock[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  /* Filtros y ordenación Stock (se conservan al cambiar de pestaña) */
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
  const [movFilterProduct, setMovFilterProduct] = useState<MovementProductFilter | null>(null)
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

  /* Cerrar modales y menú móvil con Escape */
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

  const activeProducts = useMemo(() => products.filter((p) => p.active), [products])

  const stats = useMemo<StockStats>(() => {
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

  async function handleUndoMovement(movId: number): Promise<boolean> {
    setBusyMovIds((prev) => new Set(prev).add(movId))
    try {
      const res = await deleteMovimiento(movId)
      patchLocalStock(res.stock)
      setMovements((prev) => prev.filter((m) => m.id !== movId))
      showToast('Movimiento deshecho y stock restaurado.')
      return true
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'No se pudo deshacer el movimiento.', 'error')
      return false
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

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        mobileMenuOpen={mobileMenuOpen}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        onNavigate={navigateTab}
        totalActive={stats.total}
        lowCount={stats.low}
        health={health}
        refreshing={refreshing}
        onRefresh={() => void loadAll(false)}
      />

      <main className="main-content">
        <div className="page-header">
          <div>
            <h1 className="page-title">{PAGE_META[activeTab].title}</h1>
            <p className="page-subtitle">{PAGE_META[activeTab].subtitle}</p>
          </div>

          <div className="header-actions">
            {activeTab === 'stock' && stats.low > 0 && (
              <button type="button" className="btn btn-secondary" onClick={handleCopyShoppingList}>
                <IconCopy />
                <span>Copiar lista ({stats.low})</span>
              </button>
            )}

            {(activeTab === 'stock' || activeTab === 'productos') && (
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
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => void loadAll(false)}
            >
              Reintentar
            </button>
          </div>
        )}

        {loading ? (
          <div className="loading-state">Cargando inventario de cocina...</div>
        ) : (
          <>
            {activeTab === 'stock' && (
              <StockPage
                activeProducts={activeProducts}
                stats={stats}
                search={stockSearch}
                onSearchChange={setStockSearch}
                category={stockCategory}
                onCategoryChange={setStockCategory}
                status={stockStatus}
                onStatusChange={setStockStatus}
                sort={stockSort}
                onSortChange={setStockSort}
                view={stockView}
                onViewChange={setStockView}
                onResetFilters={resetStockControls}
                busyStockIds={busyStockIds}
                onQuickStep={(p, dir, customStep) => void handleQuickStep(p, dir, customStep)}
                onOpenMoveModal={(idStock) => setMovementModalState({ open: true, idStock })}
                onOpenHistory={openProductHistory}
                onOpenCreateProduct={() => setProductModalState({ open: true, product: null })}
              />
            )}

            {activeTab === 'productos' && (
              <ProductsPage
                products={products}
                totalActive={stats.total}
                search={prodSearch}
                onSearchChange={setProdSearch}
                filterType={prodFilterType}
                onFilterTypeChange={setProdFilterType}
                status={prodStatus}
                onStatusChange={setProdStatus}
                sort={prodSort}
                onSortChange={setProdSort}
                showInactive={showInactive}
                onShowInactiveChange={setShowInactive}
                onResetFilters={resetProdControls}
                busyProductIds={busyProductIds}
                onOpenCreateProduct={() => setProductModalState({ open: true, product: null })}
                onOpenEditProduct={(product) => setProductModalState({ open: true, product })}
                onOpenHistory={openProductHistory}
                onToggleActive={(p) => void handleToggleActive(p)}
              />
            )}

            {activeTab === 'movimientos' && (
              <MovementsPage
                movements={movements}
                hasActiveProducts={activeProducts.length > 0}
                search={movSearch}
                onSearchChange={setMovSearch}
                filterType={movFilterType}
                onFilterTypeChange={setMovFilterType}
                category={movCategory}
                onCategoryChange={setMovCategory}
                sort={movSort}
                onSortChange={setMovSort}
                filterProduct={movFilterProduct}
                onClearFilterProduct={() => setMovFilterProduct(null)}
                onResetFilters={resetMovControls}
                busyMovIds={busyMovIds}
                onUndoMovement={handleUndoMovement}
                onOpenCreateMovement={() => setMovementModalState({ open: true, idStock: null })}
              />
            )}
          </>
        )}
      </main>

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

      <Toast
        toast={toast}
        onDismiss={dismissToast}
        onUndo={(id) => void handleUndoMovement(id)}
      />
    </div>
  )
}