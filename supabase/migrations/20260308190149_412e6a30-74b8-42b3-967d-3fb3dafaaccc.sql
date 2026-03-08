
-- Vendors table
CREATE TABLE public.vendors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  work_type text,
  address text,
  balance numeric DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Vendors viewable" ON public.vendors FOR SELECT USING (true);
CREATE POLICY "Vendors insertable" ON public.vendors FOR INSERT WITH CHECK (true);
CREATE POLICY "Vendors updatable" ON public.vendors FOR UPDATE USING (true);
CREATE POLICY "Vendors deletable" ON public.vendors FOR DELETE USING (true);

-- Bills table for client billing
CREATE TABLE public.bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_number text NOT NULL,
  project_id uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  date date NOT NULL,
  amount numeric NOT NULL DEFAULT 0,
  retention_percent numeric DEFAULT 10,
  retention_amount numeric DEFAULT 0,
  payable_amount numeric DEFAULT 0,
  status text DEFAULT 'Pending',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.bills ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Bills viewable" ON public.bills FOR SELECT USING (true);
CREATE POLICY "Bills insertable" ON public.bills FOR INSERT WITH CHECK (true);
CREATE POLICY "Bills updatable" ON public.bills FOR UPDATE USING (true);
CREATE POLICY "Bills deletable" ON public.bills FOR DELETE USING (true);

-- Partners table
CREATE TABLE public.partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Partners viewable" ON public.partners FOR SELECT USING (true);
CREATE POLICY "Partners insertable" ON public.partners FOR INSERT WITH CHECK (true);
CREATE POLICY "Partners updatable" ON public.partners FOR UPDATE USING (true);
CREATE POLICY "Partners deletable" ON public.partners FOR DELETE USING (true);

-- Profit shares table
CREATE TABLE public.profit_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE NOT NULL,
  partner_id uuid REFERENCES public.partners(id) ON DELETE CASCADE NOT NULL,
  share_percent numeric NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profit_shares ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Profit shares viewable" ON public.profit_shares FOR SELECT USING (true);
CREATE POLICY "Profit shares insertable" ON public.profit_shares FOR INSERT WITH CHECK (true);
CREATE POLICY "Profit shares updatable" ON public.profit_shares FOR UPDATE USING (true);
CREATE POLICY "Profit shares deletable" ON public.profit_shares FOR DELETE USING (true);

-- Activity log table
CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action text NOT NULL,
  detail text,
  entity_type text,
  entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Activity logs viewable" ON public.activity_logs FOR SELECT USING (true);
CREATE POLICY "Activity logs insertable" ON public.activity_logs FOR INSERT WITH CHECK (true);

-- Add update triggers
CREATE TRIGGER update_vendors_updated_at BEFORE UPDATE ON public.vendors FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_bills_updated_at BEFORE UPDATE ON public.bills FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
