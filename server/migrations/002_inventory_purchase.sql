-- PRIORITY 2: INVENTORY & PURCHASE MANAGEMENT

-- Product cost and low stock alert level
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS cost_price numeric(12, 2) NOT NULL DEFAULT 0;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS low_stock_threshold integer NOT NULL DEFAULT 5;

-- Suppliers
CREATE TABLE IF NOT EXISTS public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  address text,
  note text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- Purchases (stock bought from suppliers)
CREATE TABLE IF NOT EXISTS public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid REFERENCES public.suppliers(id) ON DELETE SET NULL,
  supplier_name text,
  purchase_date date NOT NULL DEFAULT CURRENT_DATE,
  invoice_no text,
  items_cost numeric(12, 2) NOT NULL DEFAULT 0,
  other_cost numeric(12, 2) NOT NULL DEFAULT 0,
  total_cost numeric(12, 2) NOT NULL DEFAULT 0,
  note text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS purchases_date_idx
  ON public.purchases (purchase_date DESC);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_id uuid NOT NULL
    REFERENCES public.purchases(id) ON DELETE CASCADE,
  product_id uuid
    REFERENCES public.products(id) ON DELETE SET NULL,
  product_name text NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_cost numeric(12, 2) NOT NULL CHECK (unit_cost >= 0)
);

-- Every stock change (in / out) with its reason
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id bigserial PRIMARY KEY,
  product_id uuid
    REFERENCES public.products(id) ON DELETE CASCADE,
  change integer NOT NULL,
  stock_after integer NOT NULL,
  movement_type text NOT NULL,
  reference_id text,
  note text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS stock_movements_product_idx
  ON public.stock_movements (product_id, created_at DESC);

-- Opening stock row for existing products
INSERT INTO public.stock_movements
  (product_id, change, stock_after, movement_type, note)
SELECT p.id, p.stock, p.stock, 'opening', 'Opening stock'
FROM public.products p
WHERE NOT EXISTS (
  SELECT 1 FROM public.stock_movements m
  WHERE m.product_id = p.id
);
