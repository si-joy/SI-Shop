-- CUSTOMER ACCOUNTS
-- One account per phone number. Created after the first order,
-- when the customer sets a password on the order-confirmed screen.
CREATE TABLE IF NOT EXISTS public.customer_accounts (
  phone text PRIMARY KEY,
  name text NOT NULL DEFAULT '',
  password_hash text NOT NULL,
  failed_logins integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS orders_phone_created_idx
  ON public.orders (phone, created_at DESC);
