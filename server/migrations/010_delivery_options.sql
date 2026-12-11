-- SELF DELIVERY + PARCEL REDIRECT
-- delivery_method: 'courier' (Steadfast) or 'self' (delivered by Lumiso)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS delivery_method text NOT NULL DEFAULT 'courier';

-- A parcel the first customer refused, sent on to a new customer
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS redirected_from uuid;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS redirected_to uuid;
