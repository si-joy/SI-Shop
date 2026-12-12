-- PRIORITY 4-6: CUSTOMER PROFILES, THANK YOU CARD, COURIER SYNC

-- Notes and tags for a customer (customers are identified by phone number)
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  phone text PRIMARY KEY,
  tag text NOT NULL DEFAULT 'normal',
  note text,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- Thank you card text (editable in Settings)
INSERT INTO public.si_shop_settings (key, value)
VALUES (
  'thank_you_card',
  '{"title": "ধন্যবাদ!", "message": "SI Shop-এর সাথে থাকার জন্য আন্তরিক ধন্যবাদ। আপনার ঘর আলোয় ভরে উঠুক। কোনো সমস্যা হলে আমাদের সাথে যোগাযোগ করুন।", "footer": "SI Shop", "offer": ""}'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- Webhook event log (created earlier on some databases)
CREATE TABLE IF NOT EXISTS public.steadfast_webhook_events (
  id bigserial PRIMARY KEY,
  idempotency_key text NOT NULL UNIQUE,
  notification_type text,
  payload jsonb,
  received_at timestamptz NOT NULL DEFAULT NOW()
);

-- Faster courier lookups
CREATE INDEX IF NOT EXISTS orders_consignment_idx
  ON public.orders (steadfast_consignment_id);

CREATE INDEX IF NOT EXISTS orders_courier_invoice_idx
  ON public.orders (courier_invoice);
