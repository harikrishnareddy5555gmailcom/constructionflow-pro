
-- Create update_updated_at function if not exists
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

-- PROJECTS
CREATE TABLE public.projects (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  client TEXT,
  contract_value NUMERIC DEFAULT 0,
  status TEXT DEFAULT 'Not Started',
  start_date DATE,
  end_date DATE,
  location TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Projects are viewable by everyone" ON public.projects FOR SELECT USING (true);
CREATE POLICY "Projects can be inserted by anyone" ON public.projects FOR INSERT WITH CHECK (true);
CREATE POLICY "Projects can be updated by anyone" ON public.projects FOR UPDATE USING (true);
CREATE POLICY "Projects can be deleted by anyone" ON public.projects FOR DELETE USING (true);
CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- BORROWINGS
CREATE TABLE public.borrowings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('loan', 'credit-card')),
  lender TEXT NOT NULL,
  borrowed_amount NUMERIC NOT NULL DEFAULT 0,
  processing_fee NUMERIC DEFAULT 0,
  bank_charges NUMERIC DEFAULT 0,
  penalty_charges NUMERIC DEFAULT 0,
  monthly_rate NUMERIC DEFAULT 0,
  borrow_date DATE NOT NULL,
  notes TEXT,
  status TEXT DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.borrowings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Borrowings viewable" ON public.borrowings FOR SELECT USING (true);
CREATE POLICY "Borrowings insertable" ON public.borrowings FOR INSERT WITH CHECK (true);
CREATE POLICY "Borrowings updatable" ON public.borrowings FOR UPDATE USING (true);
CREATE POLICY "Borrowings deletable" ON public.borrowings FOR DELETE USING (true);
CREATE TRIGGER update_borrowings_updated_at BEFORE UPDATE ON public.borrowings FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- REPAYMENTS
CREATE TABLE public.repayments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  borrowing_id UUID NOT NULL REFERENCES public.borrowings(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  date DATE NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.repayments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Repayments viewable" ON public.repayments FOR SELECT USING (true);
CREATE POLICY "Repayments insertable" ON public.repayments FOR INSERT WITH CHECK (true);
CREATE POLICY "Repayments updatable" ON public.repayments FOR UPDATE USING (true);
CREATE POLICY "Repayments deletable" ON public.repayments FOR DELETE USING (true);

-- EQUIPMENT RENTALS
CREATE TABLE public.equipment_rentals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  equipment_name TEXT NOT NULL,
  vendor TEXT,
  rental_type TEXT DEFAULT 'monthly' CHECK (rental_type IN ('monthly', 'daily', 'lumpsum')),
  rate_amount NUMERIC DEFAULT 0,
  advance_paid NUMERIC DEFAULT 0,
  start_date DATE,
  end_date DATE,
  status TEXT DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.equipment_rentals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Equipment rentals viewable" ON public.equipment_rentals FOR SELECT USING (true);
CREATE POLICY "Equipment rentals insertable" ON public.equipment_rentals FOR INSERT WITH CHECK (true);
CREATE POLICY "Equipment rentals updatable" ON public.equipment_rentals FOR UPDATE USING (true);
CREATE POLICY "Equipment rentals deletable" ON public.equipment_rentals FOR DELETE USING (true);
CREATE TRIGGER update_equipment_rentals_updated_at BEFORE UPDATE ON public.equipment_rentals FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RENTAL PAYMENTS
CREATE TABLE public.rental_payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rental_id UUID NOT NULL REFERENCES public.equipment_rentals(id) ON DELETE CASCADE,
  amount NUMERIC NOT NULL,
  date DATE NOT NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.rental_payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Rental payments viewable" ON public.rental_payments FOR SELECT USING (true);
CREATE POLICY "Rental payments insertable" ON public.rental_payments FOR INSERT WITH CHECK (true);
CREATE POLICY "Rental payments updatable" ON public.rental_payments FOR UPDATE USING (true);
CREATE POLICY "Rental payments deletable" ON public.rental_payments FOR DELETE USING (true);

-- WORK LOGS
CREATE TABLE public.work_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  description TEXT,
  status TEXT DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.work_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Work logs viewable" ON public.work_logs FOR SELECT USING (true);
CREATE POLICY "Work logs insertable" ON public.work_logs FOR INSERT WITH CHECK (true);
CREATE POLICY "Work logs updatable" ON public.work_logs FOR UPDATE USING (true);
CREATE POLICY "Work logs deletable" ON public.work_logs FOR DELETE USING (true);
CREATE TRIGGER update_work_logs_updated_at BEFORE UPDATE ON public.work_logs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- WORK LOG IMAGES
CREATE TABLE public.work_log_images (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  work_log_id UUID NOT NULL REFERENCES public.work_logs(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  caption TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.work_log_images ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Work log images viewable" ON public.work_log_images FOR SELECT USING (true);
CREATE POLICY "Work log images insertable" ON public.work_log_images FOR INSERT WITH CHECK (true);
CREATE POLICY "Work log images deletable" ON public.work_log_images FOR DELETE USING (true);

-- EXPENSES
CREATE TABLE public.expenses (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  category TEXT,
  description TEXT,
  amount NUMERIC NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Expenses viewable" ON public.expenses FOR SELECT USING (true);
CREATE POLICY "Expenses insertable" ON public.expenses FOR INSERT WITH CHECK (true);
CREATE POLICY "Expenses updatable" ON public.expenses FOR UPDATE USING (true);
CREATE POLICY "Expenses deletable" ON public.expenses FOR DELETE USING (true);
CREATE TRIGGER update_expenses_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- PAYMENTS (client payments received)
CREATE TABLE public.payments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL,
  bill_number TEXT,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE,
  status TEXT DEFAULT 'Pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Payments viewable" ON public.payments FOR SELECT USING (true);
CREATE POLICY "Payments insertable" ON public.payments FOR INSERT WITH CHECK (true);
CREATE POLICY "Payments updatable" ON public.payments FOR UPDATE USING (true);
CREATE POLICY "Payments deletable" ON public.payments FOR DELETE USING (true);
CREATE TRIGGER update_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- STORAGE for work log images
INSERT INTO storage.buckets (id, name, public) VALUES ('work-log-images', 'work-log-images', true);
CREATE POLICY "Work log images publicly accessible" ON storage.objects FOR SELECT USING (bucket_id = 'work-log-images');
CREATE POLICY "Anyone can upload work log images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'work-log-images');
CREATE POLICY "Anyone can delete work log images" ON storage.objects FOR DELETE USING (bucket_id = 'work-log-images');
