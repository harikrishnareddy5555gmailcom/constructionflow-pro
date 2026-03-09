
-- Capital contributions: tracks when partners invest money
CREATE TABLE public.capital_contributions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT 'Cash',
  interest_rate NUMERIC DEFAULT 0,
  date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Capital withdrawals: tracks when partners withdraw money
CREATE TABLE public.capital_withdrawals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Capital returns: tracks when capital is returned to partners
CREATE TABLE public.capital_returns (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  partner_id UUID NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- RLS for capital_contributions
ALTER TABLE public.capital_contributions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Capital contributions viewable" ON public.capital_contributions FOR SELECT TO authenticated USING (true);
CREATE POLICY "Capital contributions insertable" ON public.capital_contributions FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital contributions updatable" ON public.capital_contributions FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital contributions deletable" ON public.capital_contributions FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS for capital_withdrawals
ALTER TABLE public.capital_withdrawals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Capital withdrawals viewable" ON public.capital_withdrawals FOR SELECT TO authenticated USING (true);
CREATE POLICY "Capital withdrawals insertable" ON public.capital_withdrawals FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital withdrawals updatable" ON public.capital_withdrawals FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital withdrawals deletable" ON public.capital_withdrawals FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));

-- RLS for capital_returns
ALTER TABLE public.capital_returns ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Capital returns viewable" ON public.capital_returns FOR SELECT TO authenticated USING (true);
CREATE POLICY "Capital returns insertable" ON public.capital_returns FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital returns updatable" ON public.capital_returns FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Capital returns deletable" ON public.capital_returns FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
