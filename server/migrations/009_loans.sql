-- PERSONAL LOANS: money borrowed from / lent to people
-- Not part of the shop's sales or profit.
CREATE TABLE IF NOT EXISTS public.loan_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  note text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);

-- borrowed: they gave me money      repaid:   I paid them back
-- lent:     I gave them money       received: they paid me back
CREATE TABLE IF NOT EXISTS public.loan_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id uuid NOT NULL REFERENCES public.loan_people(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('borrowed', 'repaid', 'lent', 'received')),
  amount numeric(12, 2) NOT NULL CHECK (amount > 0),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  note text,
  created_by text,
  created_at timestamptz NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS loan_entries_person_idx
  ON public.loan_entries (person_id, entry_date DESC, created_at DESC);
