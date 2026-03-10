
-- Work Contracts table (labour/machine contracts per project)
CREATE TABLE public.work_contracts (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  contract_name TEXT NOT NULL,
  contractor_name TEXT NOT NULL,
  work_type TEXT,
  rate_per_unit NUMERIC NOT NULL DEFAULT 0,
  unit_type TEXT NOT NULL DEFAULT 'meter',
  status TEXT DEFAULT 'Active',
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.work_contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Work contracts viewable" ON public.work_contracts FOR SELECT TO public USING (true);
CREATE POLICY "Work contracts insertable" ON public.work_contracts FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Work contracts updatable" ON public.work_contracts FOR UPDATE TO public USING (true);
CREATE POLICY "Work contracts deletable" ON public.work_contracts FOR DELETE TO public USING (true);

-- Work Entries (daily work records per contract)
CREATE TABLE public.work_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.work_contracts(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  quantity NUMERIC NOT NULL DEFAULT 0,
  amount NUMERIC NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.work_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Work entries viewable" ON public.work_entries FOR SELECT TO public USING (true);
CREATE POLICY "Work entries insertable" ON public.work_entries FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Work entries updatable" ON public.work_entries FOR UPDATE TO public USING (true);
CREATE POLICY "Work entries deletable" ON public.work_entries FOR DELETE TO public USING (true);

-- Contract Payments (advance, partial, monthly payments to contractors)
CREATE TABLE public.contract_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  contract_id UUID NOT NULL REFERENCES public.work_contracts(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  payment_type TEXT NOT NULL DEFAULT 'payment',
  paid_by_partner_id UUID REFERENCES public.partners(id),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.contract_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Contract payments viewable" ON public.contract_payments FOR SELECT TO public USING (true);
CREATE POLICY "Contract payments insertable" ON public.contract_payments FOR INSERT TO public WITH CHECK (true);
CREATE POLICY "Contract payments updatable" ON public.contract_payments FOR UPDATE TO public USING (true);
CREATE POLICY "Contract payments deletable" ON public.contract_payments FOR DELETE TO public USING (true);

-- Add paid_by_partner_id to expenses
ALTER TABLE public.expenses ADD COLUMN paid_by_partner_id UUID REFERENCES public.partners(id);
