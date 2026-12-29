import { useState } from 'react'

export default function App() {
  const [count, setCount] = useState(0)

  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        fontFamily: 'system-ui, -apple-system, sans-serif',
        background: '#0f172a',
        color: '#f8fafc',
        padding: '2rem',
        boxSizing: 'border-box',
      }}
    >
      <section
        style={{
          maxWidth: '480px',
          width: '100%',
          background: '#1e293b',
          borderRadius: '16px',
          padding: '2rem',
          textAlign: 'center',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.35)',
        }}
      >
        <span
          style={{
            display: 'inline-block',
            padding: '0.25rem 0.75rem',
            borderRadius: '999px',
            background: '#10b981',
            color: '#052e16',
            fontWeight: 700,
            fontSize: '0.8rem',
            marginBottom: '1rem',
          }}
        >
          DESPLIEGUE CORRECTO
        </span>

        <h1 style={{ margin: '0 0 0.5rem', fontSize: '1.75rem' }}>
          Web React en servidor local
        </h1>
        <p style={{ margin: '0 0 1.5rem', color: '#94a3b8' }}>
          Servida desde <strong>{window.location.origin}</strong>
        </p>

        <button
          type="button"
          onClick={() => setCount((c) => c + 1)}
          style={{
            background: '#38bdf8',
            color: '#082f49',
            border: 'none',
            borderRadius: '10px',
            padding: '0.75rem 1.25rem',
            fontWeight: 700,
            fontSize: '1rem',
            cursor: 'pointer',
          }}
        >
          Prueba interactiva version 2: {count}
        </button>
      </section>
    </main>
  )
}