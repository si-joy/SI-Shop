-- PRIORITY 1: ORDER MANAGEMENT

-- Status change history for every order
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id bigserial PRIMARY KEY,
  order_id uuid NOT NULL
    REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  payment_status text,
  note text,
  changed_by text,
  changed_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS order_status_history_order_idx
  ON public.order_status_history (order_id, changed_at);

-- Payment tracking
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivered_at timestamptz;

-- Faster order search
CREATE INDEX IF NOT EXISTS orders_created_at_idx
  ON public.orders (created_at DESC);

CREATE INDEX IF NOT EXISTS orders_phone_idx
  ON public.orders (phone);

-- Starting history row for orders that already exist
INSERT INTO public.order_status_history
  (order_id, from_status, to_status, payment_status, note, changed_at)
SELECT
  o.id, NULL, o.status, o.payment_status, 'Existing order', o.created_at
FROM public.orders o
WHERE NOT EXISTS (
  SELECT 1 FROM public.order_status_history h
  WHERE h.order_id = o.id
);

-- Allow every Lumiso order status (old constraint did not include 'returned')
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE nsp.nspname = 'public'
      AND rel.relname = 'orders'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) ILIKE '%status%'
      AND pg_get_constraintdef(con.oid) NOT ILIKE '%payment_status%'
      AND pg_get_constraintdef(con.oid) NOT ILIKE '%courier%'
  LOOP
    EXECUTE format('ALTER TABLE public.orders DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN (
    'pending', 'confirmed', 'processing', 'shipped',
    'delivered', 'cancelled', 'returned'
  ));
