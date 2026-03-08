
-- Ledger entries table - single source of truth for all financial transactions
CREATE TABLE public.ledger_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  transaction_type text NOT NULL,
  reference_module text NOT NULL,
  reference_id uuid,
  debit_account text NOT NULL,
  credit_account text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  description text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Ledger viewable" ON public.ledger_entries FOR SELECT USING (true);
CREATE POLICY "Ledger insertable" ON public.ledger_entries FOR INSERT WITH CHECK (true);
CREATE POLICY "Ledger deletable" ON public.ledger_entries FOR DELETE USING (true);

-- Index for fast lookups
CREATE INDEX idx_ledger_project ON public.ledger_entries(project_id);
CREATE INDEX idx_ledger_type ON public.ledger_entries(transaction_type);
CREATE INDEX idx_ledger_ref ON public.ledger_entries(reference_module, reference_id);
