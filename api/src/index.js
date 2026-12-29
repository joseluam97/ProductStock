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
const OUT_MOVEMENT_TYPES = new Set([
  'consumo_cocina',
  'merma_caducidad',
  'salida_regalo',
])

function parsePositiveInt(value) {
  const num = Number(value)
  return Number.isInteger(num) && num > 0 ? num : null
}

function round2(value) {
  return Math.round(value * 100) / 100
}

function mapProductRow(row) {
  const quantity = Number(row.quantity)
  const quantityAlert = Number(row.quantity_alert)
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    unit: row.unit,
    active: Boolean(row.active),
    created_at: row.created_at,
    id_stock: row.id_stock,
    quantity,
    quantity_alert: quantityAlert,
    update_date: row.update_date,
    low_stock: Boolean(row.low_stock ?? quantity <= quantityAlert),
    movement_count: Number(row.movement_count ?? 0),
    last_movement_date: row.last_movement_date ?? null,
  }
}

function mapMovementRow(row) {
  return {
    id: row.id,
    id_stock: row.id_stock,
    type: row.type,
    quantity: Number(row.quantity),
    date: row.date,
    notes: row.notes,
    product_id: row.product_id,
    product_name: row.product_name,
    product_type: row.product_type,
    product_unit: row.product_unit,
  }
}

async function getStockMovementStats(client, idStock) {
  const res = await client.query(
    `SELECT
       COUNT(*)::int AS movement_count,
       MAX(date) AS last_movement_date
     FROM stock_movements
     WHERE id_stock = $1`,
    [idStock]
  )
  return {
    movement_count: Number(res.rows[0]?.movement_count ?? 0),
    last_movement_date: res.rows[0]?.last_movement_date ?? null,
  }
}

// 1. Estado de salud y conexión con PostgreSQL
app.get('/api/health', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT NOW() AS db_time, current_database() AS db_name'
    )
    res.json({ ok: true, ...result.rows[0] })
  } catch (err) {
    console.error('Error en /api/health:', err.message)
    res.status(500).json({ ok: false, error: 'No se pudo conectar a PostgreSQL' })
  }
})

// 2. Listar productos ordenados por más movimientos y luego alfabéticamente
app.get('/api/productos', async (req, res) => {
  const includeInactive = req.query.includeInactive === 'true'
  try {
    const result = await pool.query(
      `
      SELECT
        p.id,
        p.name,
        p.type,
        p.unit,
        p.active,
        p.created_at,
        s.id AS id_stock,
        s.quantity,
        s.quantity_alert,
        s.update_date,
        (s.quantity <= s.quantity_alert) AS low_stock,
        COALESCE(m.movement_count, 0)::int AS movement_count,
        m.last_movement_date
      FROM producto p
      INNER JOIN stock s ON s.id_producto = p.id
      LEFT JOIN (
        SELECT
          id_stock,
          COUNT(*)::int AS movement_count,
          MAX(date) AS last_movement_date
        FROM stock_movements
        GROUP BY id_stock
      ) m ON m.id_stock = s.id
      WHERE ($1::boolean OR p.active = TRUE)
      ORDER BY p.active DESC, COALESCE(m.movement_count, 0) DESC, LOWER(p.name) ASC
      `,
      [includeInactive]
    )
    res.json(result.rows.map(mapProductRow))
  } catch (err) {
    console.error('Error en GET /api/productos:', err.message)
    res.status(500).json({ error: 'Error al consultar productos' })
  }
})

// 3. Crear producto + fila de stock (+ movimiento inicial si stock > 0)
app.post('/api/productos', async (req, res) => {
  const { name, type, unit = 'ud', quantity = 0, quantity_alert = 0 } = req.body ?? {}

  const cleanName = String(name ?? '').trim()
  const cleanUnit = String(unit ?? '').trim() || 'ud'
  const initQty = round2(Number(quantity))
  const alertQty = round2(Number(quantity_alert))

  if (!cleanName) {
    return res.status(400).json({ error: 'El nombre del producto es obligatorio' })
  }
  if (!VALID_PRODUCT_TYPES.has(type)) {
    return res.status(400).json({ error: 'La categoría debe ser Fresco, Congelado o Estanteria' })
  }
  if (!Number.isFinite(initQty) || initQty < 0) {
    return res.status(400).json({ error: 'El stock inicial debe ser 0 o mayor' })
  }
  if (!Number.isFinite(alertQty) || alertQty < 0) {
    return res.status(400).json({ error: 'La alerta mínima debe ser 0 o mayor' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const prodRes = await client.query(
      `INSERT INTO producto (name, type, unit)
       VALUES ($1, $2, $3)
       RETURNING id, name, type, unit, active, created_at`,
      [cleanName, type, cleanUnit]
    )
    const prod = prodRes.rows[0]

    const stockRes = await client.query(
      `INSERT INTO stock (id_producto, quantity, quantity_alert)
       VALUES ($1, $2, $3)
       RETURNING id AS id_stock, quantity, quantity_alert, update_date`,
      [prod.id, initQty, alertQty]
    )
    const st = stockRes.rows[0]

    if (initQty > 0) {
      await client.query(
        `INSERT INTO stock_movements (id_stock, type, quantity, notes)
         VALUES ($1, 'entrada_compra', $2, $3)`,
        [st.id_stock, initQty, 'Stock inicial al crear producto']
      )
    }

    const movStats = await getStockMovementStats(client, st.id_stock)
    await client.query('COMMIT')

    res.status(201).json(
      mapProductRow({
        ...prod,
        ...st,
        ...movStats,
        low_stock: Number(st.quantity) <= Number(st.quantity_alert),
      })
    )
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en POST /api/productos:', err.message)
    res.status(500).json({ error: 'Error al crear el producto' })
  } finally {
    client.release()
  }
})

// 4. Editar producto (nombre, categoría, unidad, estado activo y alerta mínima)
app.patch('/api/productos/:id', async (req, res) => {
  const productId = parsePositiveInt(req.params.id)
  if (!productId) {
    return res.status(400).json({ error: 'ID de producto no válido' })
  }

  const body = req.body ?? {}
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const currentRes = await client.query(
      `SELECT
         p.id, p.name, p.type, p.unit, p.active, p.created_at,
         s.id AS id_stock, s.quantity, s.quantity_alert, s.update_date
       FROM producto p
       INNER JOIN stock s ON s.id_producto = p.id
       WHERE p.id = $1
       FOR UPDATE`,
      [productId]
    )

    if (currentRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Producto no encontrado' })
    }

    const current = currentRes.rows[0]
    const nextName = body.name !== undefined ? String(body.name).trim() : current.name
    const nextType = body.type !== undefined ? body.type : current.type
    const nextUnit = body.unit !== undefined ? String(body.unit).trim() || 'ud' : current.unit
    const nextActive = body.active !== undefined ? Boolean(body.active) : current.active
    const hasAlert = body.quantity_alert !== undefined
    const nextAlert = hasAlert
      ? round2(Number(body.quantity_alert))
      : Number(current.quantity_alert)

    if (!nextName) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'El nombre del producto no puede estar vacío' })
    }
    if (!VALID_PRODUCT_TYPES.has(nextType)) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'Categoría no válida' })
    }
    if (!Number.isFinite(nextAlert) || nextAlert < 0) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'La alerta mínima debe ser 0 o mayor' })
    }

    const updProdRes = await client.query(
      `UPDATE producto
       SET name = $1, type = $2, unit = $3, active = $4
       WHERE id = $5
       RETURNING id, name, type, unit, active, created_at`,
      [nextName, nextType, nextUnit, nextActive, productId]
    )

    let stockRow = {
      id_stock: current.id_stock,
      quantity: current.quantity,
      quantity_alert: current.quantity_alert,
      update_date: current.update_date,
    }

    if (hasAlert) {
      const updStockRes = await client.query(
        `UPDATE stock
         SET quantity_alert = $1
         WHERE id = $2
         RETURNING id AS id_stock, quantity, quantity_alert, update_date`,
        [nextAlert, current.id_stock]
      )
      stockRow = updStockRes.rows[0]
    }

    const movStats = await getStockMovementStats(client, stockRow.id_stock)
    await client.query('COMMIT')

    res.json(
      mapProductRow({
        ...updProdRes.rows[0],
        ...stockRow,
        ...movStats,
        low_stock: Number(stockRow.quantity) <= Number(stockRow.quantity_alert),
      })
    )
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en PATCH /api/productos/:id:', err.message)
    res.status(500).json({ error: 'Error al actualizar el producto' })
  } finally {
    client.release()
  }
})

// 5. Ajuste exacto de stock (registra ajuste_inventario automático) y/o cambio de alerta
app.patch('/api/stock/:id_stock', async (req, res) => {
  const idStock = parsePositiveInt(req.params.id_stock)
  if (!idStock) {
    return res.status(400).json({ error: 'ID de stock no válido' })
  }

  const body = req.body ?? {}
  const hasNewQty = body.new_quantity !== undefined
  const hasAlert = body.quantity_alert !== undefined
  const notes = body.notes ? String(body.notes).trim() : null

  if (!hasNewQty && !hasAlert) {
    return res.status(400).json({ error: 'Debes indicar new_quantity o quantity_alert' })
  }

  const newQty = hasNewQty ? round2(Number(body.new_quantity)) : 0
  const newAlert = hasAlert ? round2(Number(body.quantity_alert)) : 0

  if (hasNewQty && (!Number.isFinite(newQty) || newQty < 0)) {
    return res.status(400).json({ error: 'La cantidad real debe ser 0 o mayor' })
  }
  if (hasAlert && (!Number.isFinite(newAlert) || newAlert < 0)) {
    return res.status(400).json({ error: 'La alerta mínima debe ser 0 o mayor' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const lockRes = await client.query(
      `SELECT
         s.id AS id_stock,
         s.id_producto,
         s.quantity,
         s.quantity_alert,
         s.update_date,
         p.name AS product_name,
         p.type AS product_type,
         p.unit AS product_unit
       FROM stock s
       INNER JOIN producto p ON p.id = s.id_producto
       WHERE s.id = $1
       FOR UPDATE OF s`,
      [idStock]
    )

    if (lockRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Registro de stock no encontrado' })
    }

    const current = lockRes.rows[0]
    let movement = null
    let updatedStock = {
      id_stock: current.id_stock,
      id_producto: current.id_producto,
      quantity: Number(current.quantity),
      quantity_alert: Number(current.quantity_alert),
      update_date: current.update_date,
    }

    if (hasNewQty) {
      const diffRes = await client.query(
        'SELECT ($1::numeric - quantity) AS delta FROM stock WHERE id = $2',
        [newQty, idStock]
      )
      const delta = Number(diffRes.rows[0].delta)

      const updRes = await client.query(
        `UPDATE stock
         SET quantity = $1::numeric,
             quantity_alert = CASE WHEN $2::boolean THEN $3::numeric ELSE quantity_alert END
         WHERE id = $4
         RETURNING id AS id_stock, id_producto, quantity, quantity_alert, update_date`,
        [newQty, hasAlert, newAlert, idStock]
      )
      updatedStock = {
        ...updRes.rows[0],
        quantity: Number(updRes.rows[0].quantity),
        quantity_alert: Number(updRes.rows[0].quantity_alert),
      }

      if (delta !== 0) {
        const movRes = await client.query(
          `INSERT INTO stock_movements (id_stock, type, quantity, notes)
           VALUES ($1, 'ajuste_inventario', $2::numeric, $3)
           RETURNING id, id_stock, type, quantity, date, notes`,
          [idStock, delta, notes || 'Ajuste de inventario']
        )
        movement = mapMovementRow({
          ...movRes.rows[0],
          product_id: current.id_producto,
          product_name: current.product_name,
          product_type: current.product_type,
          product_unit: current.product_unit,
        })
      }
    } else if (hasAlert) {
      const updRes = await client.query(
        `UPDATE stock
         SET quantity_alert = $1::numeric
         WHERE id = $2
         RETURNING id AS id_stock, id_producto, quantity, quantity_alert, update_date`,
        [newAlert, idStock]
      )
      updatedStock = {
        ...updRes.rows[0],
        quantity: Number(updRes.rows[0].quantity),
        quantity_alert: Number(updRes.rows[0].quantity_alert),
      }
    }

    const movStats = await getStockMovementStats(client, idStock)
    await client.query('COMMIT')

    res.json({
      stock: {
        ...updatedStock,
        ...movStats,
        low_stock: updatedStock.quantity <= updatedStock.quantity_alert,
      },
      movement,
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en PATCH /api/stock/:id_stock:', err.message)
    res.status(500).json({ error: 'Error al ajustar el stock' })
  } finally {
    client.release()
  }
})

// 6. Consultar historial de movimientos
app.get('/api/movimientos', async (req, res) => {
  const conditions = []
  const params = []

  if (req.query.id_stock) {
    const idStock = parsePositiveInt(req.query.id_stock)
    if (!idStock) {
      return res.status(400).json({ error: 'id_stock no válido' })
    }
    params.push(idStock)
    conditions.push(`m.id_stock = $${params.length}`)
  }

  if (req.query.type && req.query.type !== 'Todos') {
    if (!VALID_MOVEMENT_TYPES.has(req.query.type)) {
      return res.status(400).json({ error: 'Tipo de movimiento no válido' })
    }
    params.push(req.query.type)
    conditions.push(`m.type = $${params.length}`)
  }

  if (req.query.search && String(req.query.search).trim()) {
    params.push(`%${String(req.query.search).trim()}%`)
    conditions.push(`(p.name ILIKE $${params.length} OR COALESCE(m.notes, '') ILIKE $${params.length})`)
  }

  const rawLimit = parsePositiveInt(req.query.limit) ?? 150
  const limit = Math.min(rawLimit, 500)
  params.push(limit)

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''

  try {
    const result = await pool.query(
      `
      SELECT
        m.id,
        m.id_stock,
        m.type,
        m.quantity,
        m.date,
        m.notes,
        p.id AS product_id,
        p.name AS product_name,
        p.type AS product_type,
        p.unit AS product_unit
      FROM stock_movements m
      INNER JOIN stock s ON s.id = m.id_stock
      INNER JOIN producto p ON p.id = s.id_producto
      ${whereClause}
      ORDER BY m.date DESC, m.id DESC
      LIMIT $${params.length}
      `,
      params
    )
    res.json(result.rows.map(mapMovementRow))
  } catch (err) {
    console.error('Error en GET /api/movimientos:', err.message)
    res.status(500).json({ error: 'Error al consultar movimientos' })
  }
})

// 7. Registrar movimiento (calcula y valida signo según el tipo)
app.post('/api/movimientos', async (req, res) => {
  const { id_stock, type, quantity, notes = null } = req.body ?? {}
  const idStock = parsePositiveInt(id_stock)
  const rawQty = Number(quantity)

  if (!idStock) {
    return res.status(400).json({ error: 'id_stock no válido' })
  }
  if (!VALID_MOVEMENT_TYPES.has(type)) {
    return res.status(400).json({ error: 'Tipo de movimiento no válido' })
  }
  if (!Number.isFinite(rawQty)) {
    return res.status(400).json({ error: 'La cantidad debe ser un número válido' })
  }

  let signedDelta = rawQty
  if (type === 'entrada_compra') {
    signedDelta = Math.abs(rawQty)
  } else if (OUT_MOVEMENT_TYPES.has(type)) {
    signedDelta = -Math.abs(rawQty)
  }
  signedDelta = round2(signedDelta)

  if (signedDelta === 0) {
    return res.status(400).json({ error: 'La cantidad debe ser distinta de 0' })
  }

  const cleanNotes = notes ? String(notes).trim() : null
  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const stockInfoRes = await client.query(
      `SELECT
         s.id,
         s.id_producto,
         p.name AS product_name,
         p.type AS product_type,
         p.unit AS product_unit
       FROM stock s
       INNER JOIN producto p ON p.id = s.id_producto
       WHERE s.id = $1
       FOR UPDATE OF s`,
      [idStock]
    )

    if (stockInfoRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Registro de stock no encontrado' })
    }

    const info = stockInfoRes.rows[0]

    const updateRes = await client.query(
      `UPDATE stock
       SET quantity = quantity + $1::numeric
       WHERE id = $2 AND quantity + $1::numeric >= 0
       RETURNING id AS id_stock, id_producto, quantity, quantity_alert, update_date`,
      [signedDelta, idStock]
    )

    if (updateRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'El stock resultante no puede ser negativo' })
    }

    const movRes = await client.query(
      `INSERT INTO stock_movements (id_stock, type, quantity, notes)
       VALUES ($1, $2, $3::numeric, $4)
       RETURNING id, id_stock, type, quantity, date, notes`,
      [idStock, type, signedDelta, cleanNotes]
    )

    const movStats = await getStockMovementStats(client, idStock)
    await client.query('COMMIT')

    const st = updateRes.rows[0]
    res.status(201).json({
      movement: mapMovementRow({
        ...movRes.rows[0],
        product_id: info.id_producto,
        product_name: info.product_name,
        product_type: info.product_type,
        product_unit: info.product_unit,
      }),
      stock: {
        id_stock: st.id_stock,
        id_producto: st.id_producto,
        quantity: Number(st.quantity),
        quantity_alert: Number(st.quantity_alert),
        update_date: st.update_date,
        low_stock: Number(st.quantity) <= Number(st.quantity_alert),
        ...movStats,
      },
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en POST /api/movimientos:', err.message)
    res.status(500).json({ error: 'Error al registrar el movimiento' })
  } finally {
    client.release()
  }
})

// 8. Deshacer/eliminar un movimiento y revertir el stock atómicamente
app.delete('/api/movimientos/:id', async (req, res) => {
  const movId = parsePositiveInt(req.params.id)
  if (!movId) {
    return res.status(400).json({ error: 'ID de movimiento no válido' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')

    const refRes = await client.query(
      'SELECT id_stock FROM stock_movements WHERE id = $1',
      [movId]
    )
    if (refRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'Movimiento no encontrado' })
    }

    const idStock = refRes.rows[0].id_stock
    await client.query('SELECT id FROM stock WHERE id = $1 FOR UPDATE', [idStock])

    const delRes = await client.query(
      `DELETE FROM stock_movements
       WHERE id = $1 AND id_stock = $2
       RETURNING id, id_stock, type, quantity`,
      [movId, idStock]
    )
    if (delRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(404).json({ error: 'El movimiento ya había sido eliminado' })
    }

    const deleted = delRes.rows[0]
    const updRes = await client.query(
      `UPDATE stock
       SET quantity = quantity - $1::numeric
       WHERE id = $2 AND quantity - $1::numeric >= 0
       RETURNING id AS id_stock, id_producto, quantity, quantity_alert, update_date`,
      [deleted.quantity, idStock]
    )

    if (updRes.rowCount === 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({
        error: 'No se puede deshacer porque dejaría el stock en negativo',
      })
    }

    const movStats = await getStockMovementStats(client, idStock)
    await client.query('COMMIT')

    const st = updRes.rows[0]
    res.json({
      ok: true,
      deleted_id: movId,
      stock: {
        id_stock: st.id_stock,
        id_producto: st.id_producto,
        quantity: Number(st.quantity),
        quantity_alert: Number(st.quantity_alert),
        update_date: st.update_date,
        low_stock: Number(st.quantity) <= Number(st.quantity_alert),
        ...movStats,
      },
    })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('Error en DELETE /api/movimientos/:id:', err.message)
    res.status(500).json({ error: 'Error al deshacer el movimiento' })
  } finally {
    client.release()
  }
})

const port = Number(process.env.PORT || 3000)
app.listen(port, () => {
  console.log(`API ProductStock escuchando en el puerto ${port}`)
})