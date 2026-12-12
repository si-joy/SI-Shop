-- SI Shop fresh database baseline, reconstructed from application SQL.
CREATE TABLE IF NOT EXISTS public.si_shop_admin_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.si_shop_sessions (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS si_shop_sessions_expire_idx ON public.si_shop_sessions(expire);
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  regular_price numeric(12,2) CHECK (regular_price >= 0),
  stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
  short_description text,
  description text,
  image_url text,
  gallery_urls text[] NOT NULL DEFAULT ARRAY[]::text[],
  is_active boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  is_best_seller boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_name text NOT NULL,
  phone text NOT NULL,
  district text NOT NULL,
  upazila text NOT NULL,
  address text NOT NULL,
  subtotal numeric(12,2) NOT NULL DEFAULT 0,
  delivery_charge numeric(12,2) NOT NULL DEFAULT 0,
  total numeric(12,2) NOT NULL DEFAULT 0,
  payment_method text NOT NULL DEFAULT 'cod',
  payment_status text NOT NULL DEFAULT 'unpaid',
  status text NOT NULL DEFAULT 'pending',
  stock_deducted boolean NOT NULL DEFAULT false,
  admin_note text,
  courier_name text,
  courier_invoice text,
  courier_booking_status text NOT NULL DEFAULT 'not_booked',
  courier_delivery_status text,
  courier_error text,
  steadfast_consignment_id bigint,
  steadfast_tracking_code text,
  courier_booked_at timestamptz,
  courier_last_checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name text NOT NULL,
  product_slug text,
  price numeric(12,2) NOT NULL CHECK (price >= 0),
  quantity integer NOT NULL CHECK (quantity > 0)
);
CREATE INDEX IF NOT EXISTS order_items_order_idx ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items(product_id);
CREATE TABLE IF NOT EXISTS public.si_shop_customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.si_shop_customer_orders (
  customer_id uuid NOT NULL REFERENCES public.si_shop_customers(id) ON DELETE CASCADE,
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  PRIMARY KEY (customer_id, order_id)
);
CREATE INDEX IF NOT EXISTS si_shop_customer_orders_order_idx ON public.si_shop_customer_orders(order_id);
