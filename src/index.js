import express from 'express'
import pg from 'pg'

const app = express()
app.use(express.json())

const pool = new pg.Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 5432),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
})

const VALID_PRODUCT_TYPES = new Set(['Fresco', 'Congelado', 'Estanteria'])
const VALID_MOVEMENT_TYPES = new Set([
  'entrada_compra',
  'consumo_cocina',
  'merma_caducidad',
  'ajuste_inventario',
  'salida_regalo',
])

// 1. Comprobar conexión con PostgreSQL
app.get('/api/health', async (_req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS db_time, current_database() AS db_name')
    res.json({ ok: true, ...result.rows[0] })
  } catch (err) {
    console.error('Error en /api/health:', err.message)
    res.status(500).json({ ok: false, error: 'No se pudo conectar a PostgreSQL' })
  }
})

// 2. Listar productos con su stock actual
app.get('/api/productos', async (_req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        p.id,
        p.name,
        p.type,
        p.unit,
        p.active,
        s.id AS id_stock,
        s.quantity,
        s.quantity_alert,
        s.update_date,
        (s.quantity <= s.quantity_alert) AS low_stock
      FROM producto p
      INNER JOIN stock s ON s.id_producto = p.id
      ORDER BY p.type, p.name
    `)
    res.json(result.rows)
  } catch (err) {
    console.error('Error en GET /api/productos:', err.message)
    res.status(500).json({ error: 'Error al consultar productos' })
  }
})

// 3. Crear producto + su fila inicial en stock (transacción)
app.post('/api/productos', async (req, res) => {
  const { name, type, unit = 'ud', quantity = 0, quantity_alert = 0 } = req.body

  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'El campo name es obligatorio' })
  }
  if (!VALID_PRODUCT_TYPES.has(type)) {
    return res.status(400).json({ error: 'type debe ser Fresco, Congelado o Estanteria' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const prodRes = await client.query(
      `INSERT INTO producto (name, type, unit)
       VALUES ($1, $2, $3)
       RETURNING id, name, type, unit, active`,
      [String(name).trim(), type, String(unit).trim() || 'ud']
    )
    const producto = prodRes.rows[0]

    const stockRes = await client.query(
      `INSERT INTO stock (id_producto, quantity, quantity_alert)
       VALUES ($1, $2, $3)
       RETURNING id AS id_stock, quantity, quantity_alert, update_date`,
      [producto.id, Number(quantity), Number(quantity_alert)]
    )

    await client.query('COMMIT')
    res.status(201).json({ ...producto, ...stockRes.rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en POST /api/productos:', err.message)
    res.status(500).json({ error: 'Error al crear el producto' })
  } finally {
    client.release()
  }
})

// 4. Registrar movimiento y recalcular stock en PostgreSQL (sin errores de redondeo JS)
app.post('/api/movimientos', async (req, res) => {
  const { id_stock, type, quantity, notes = null } = req.body
  const delta = Number(quantity)

  if (!VALID_MOVEMENT_TYPES.has(type)) {
    return res.status(400).json({ error: 'Tipo de movimiento no válido' })
  }
  if (!Number.isFinite(delta) || delta === 0) {
    return res.status(400).json({ error: 'quantity debe ser un número distinto de 0' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const existsRes = await client.query('SELECT id FROM stock WHERE id = $1 FOR UPDATE', [id_stock])
    if (existsRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Registro de stock no encontrado' })
    }

    const updateRes = await client.query(
      `UPDATE stock
       SET quantity = quantity + $1
       WHERE id = $2 AND quantity + $1 >= 0
       RETURNING id AS id_stock, id_producto, quantity, quantity_alert, update_date`,
      [delta, id_stock]
    )

    if (updateRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'El stock resultante no puede ser negativo' })
    }

    const movRes = await client.query(
      `INSERT INTO stock_movements (id_stock, type, quantity, notes)
       VALUES ($1, $2, $3, $4)
       RETURNING id, id_stock, type, quantity, date, notes`,
      [id_stock, type, delta, notes]
    )

    await client.query('COMMIT')
    res.status(201).json({ movement: movRes.rows[0], stock: updateRes.rows[0] })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en POST /api/movimientos:', err.message)
    res.status(500).json({ error: 'Error al registrar el movimiento' })
  } finally {
    client.release()
  }
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => {
  console.log(`API escuchando en el puerto ${port}`)
})