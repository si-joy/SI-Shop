-- SIGN UP WITHOUT AN ORDER
-- An account only sees ALL orders of its phone number once the number is
-- proven: when we confirm one of the account's own orders on a phone call,
-- or when the admin sets the password. Until then it sees only the orders
-- placed while logged in (or the order it was created from).
ALTER TABLE public.customer_accounts
  ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS account_phone text;

CREATE INDEX IF NOT EXISTS orders_account_phone_idx
  ON public.orders (account_phone);
