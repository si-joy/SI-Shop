-- WHERE THE ORDER CAME FROM (website, Facebook message, phone call ...)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'website';

CREATE INDEX IF NOT EXISTS orders_source_idx
  ON public.orders (source);
