-- COURIER COSTS, RETURNS & PARTIAL DELIVERY

-- What the courier actually charged you for this order (NULL = use default rate)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_cost numeric(12, 2);

-- Money collected from the customer on a returned / partial order
-- (for example only the delivery charge)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS return_collected numeric(12, 2) NOT NULL DEFAULT 0;

-- Store-wide settings (courier rates etc.)
CREATE TABLE IF NOT EXISTS public.si_shop_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

INSERT INTO public.si_shop_settings (key, value)
VALUES (
  'courier_costs',
  '{"insideDhaka": 60, "outsideDhaka": 110, "returnCharge": 0, "codPercent": 1}'::jsonb
)
ON CONFLICT (key) DO NOTHING;
