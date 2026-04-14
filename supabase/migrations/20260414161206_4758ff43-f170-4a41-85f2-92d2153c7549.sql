CREATE TABLE public.company_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text,
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.company_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Settings viewable by authenticated" ON public.company_settings FOR SELECT TO authenticated USING (true);
CREATE POLICY "Settings updatable by admin" ON public.company_settings FOR UPDATE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Settings insertable by admin" ON public.company_settings FOR INSERT TO authenticated WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
CREATE POLICY "Settings deletable by admin" ON public.company_settings FOR DELETE TO authenticated USING (has_role(auth.uid(), 'admin'::app_role));