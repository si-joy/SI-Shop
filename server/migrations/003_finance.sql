-- PRIORITY 3: DISCOUNTS, EXPENSES, AD COSTS & PROFIT

-- Discount given to a customer on an order (sent to courier as part of total)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS discount numeric(12, 2) NOT NULL DEFAULT 0;

-- Product cost at the moment the order was confirmed (for accurate profit)
ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS unit_cost numeric(12, 2);

-- Business expenses, including ad spend (optionally linked to a product)
CREATE TABLE IF NOT EXISTS public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_date date NOT NULL DEFAULT CURRENT_DATE,
  category text NOT NULL,
  amount numeric(12, 2) NOT NULL CHECK (amount >= 0),
  product_id uuid REFERENCES public.products(id) ON DELETE SET NULL,
  platform text,
  note text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS expenses_date_idx
  ON public.expenses (expense_date DESC);

CREATE INDEX IF NOT EXISTS expenses_product_idx
  ON public.expenses (product_id, expense_date);
