
CREATE TABLE public.money_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_person text NOT NULL,
  to_person text NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  date date NOT NULL,
  purpose text DEFAULT 'Transfer',
  transfer_type text NOT NULL DEFAULT 'person_to_person',
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.money_transfers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Money transfers viewable" ON public.money_transfers FOR SELECT TO authenticated USING (true);
CREATE POLICY "Money transfers insertable" ON public.money_transfers FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "Money transfers updatable" ON public.money_transfers FOR UPDATE TO authenticated USING (true);
CREATE POLICY "Money transfers deletable" ON public.money_transfers FOR DELETE TO authenticated USING (true);
