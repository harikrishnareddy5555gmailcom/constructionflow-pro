
-- Add project_id to borrowings to track which project the money was used for
ALTER TABLE public.borrowings ADD COLUMN project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL;

-- Create fund_allocations table to track how borrowed money is distributed across projects
CREATE TABLE public.fund_allocations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  borrowing_id UUID NOT NULL REFERENCES public.borrowings(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.fund_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Fund allocations viewable" ON public.fund_allocations FOR SELECT TO authenticated USING (true);
CREATE POLICY "Fund allocations insertable" ON public.fund_allocations FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Fund allocations updatable" ON public.fund_allocations FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Fund allocations deletable" ON public.fund_allocations FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- Create interest_entries table to track interest charges per borrowing per period
CREATE TABLE public.interest_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  borrowing_id UUID NOT NULL REFERENCES public.borrowings(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  rate_used NUMERIC NOT NULL DEFAULT 0,
  principal_used NUMERIC NOT NULL DEFAULT 0,
  note TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.interest_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Interest entries viewable" ON public.interest_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "Interest entries insertable" ON public.interest_entries FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Interest entries deletable" ON public.interest_entries FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'));
