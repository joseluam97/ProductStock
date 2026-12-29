import { useEffect, useState } from 'react'

type ProductoStock = {
  id: number
  name: string
  type: 'Fresco' | 'Congelado' | 'Estanteria'
  unit: string
  quantity: string
  low_stock: boolean
}

export default function App() {
  const [status, setStatus] = useState('Comprobando conexión con PostgreSQL...')
  const [productos, setProductos] = useState<ProductoStock[]>([])

  useEffect(() => {
    Promise.all([
      fetch('/api/health').then((r) => r.json()),
      fetch('/api/productos').then((r) => r.json()),
    ])
      .then(([health, items]) => {
        if (!health.ok) throw new Error(health.error || 'Error de conexión')
        setStatus(`Conectado a ${health.db_name} (${new Date(health.db_time).toLocaleString('es-ES')})`)
        setProductos(Array.isArray(items) ? items : [])
      })
      .catch((err) => setStatus(`Error: ${err.message}`))
  }, [])

  return (
    <main style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>ProductStock</h1>
      <p>{status}</p>
      <ul>
        {productos.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong> ({p.type}) — {p.quantity} {p.unit}
            {p.low_stock ? ' [Stock bajo]' : ''}
          </li>
        ))}
      </ul>
    </main>
  )
}