CREATE TABLE producto (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name        TEXT NOT NULL,
    type        TEXT NOT NULL CHECK (type IN ('Fresco', 'Congelado', 'Estanteria')),
    unit        TEXT NOT NULL DEFAULT 'ud',
    active      BOOLEAN NOT NULL DEFAULT TRUE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock (
    id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_producto     INTEGER NOT NULL UNIQUE REFERENCES producto(id) ON DELETE RESTRICT,
    quantity        NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (quantity >= 0),
    quantity_alert  NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (quantity_alert >= 0),
    update_date     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE stock_movements (
    id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_stock    INTEGER NOT NULL REFERENCES stock(id) ON DELETE RESTRICT,
    type        TEXT NOT NULL CHECK (type IN (
                    'entrada_compra',
                    'consumo_cocina',
                    'merma_caducidad',
                    'ajuste_inventario',
                    'salida_regalo'
                )),
    quantity    NUMERIC(10, 2) NOT NULL CHECK (quantity <> 0),
    date        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    notes       TEXT
);

CREATE INDEX idx_producto_type_active ON producto (type, active);
CREATE INDEX idx_stock_movements_stock_date ON stock_movements (id_stock, date DESC);

CREATE OR REPLACE FUNCTION set_update_date()
RETURNS TRIGGER AS $$
BEGIN
    NEW.update_date = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_update_date
BEFORE UPDATE ON stock
FOR EACH ROW
EXECUTE FUNCTION set_update_date();