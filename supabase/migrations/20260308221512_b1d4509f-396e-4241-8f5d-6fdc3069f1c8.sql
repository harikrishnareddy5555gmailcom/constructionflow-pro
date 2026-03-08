
CREATE TABLE public.borrowing_reminders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  borrowing_id UUID NOT NULL REFERENCES public.borrowings(id) ON DELETE CASCADE,
  reminder_type TEXT NOT NULL DEFAULT 'emi',
  due_day INTEGER NOT NULL DEFAULT 1,
  emi_amount NUMERIC DEFAULT 0,
  start_date DATE,
  end_date DATE,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.borrowing_reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Reminders viewable" ON public.borrowing_reminders FOR SELECT USING (true);
CREATE POLICY "Reminders insertable" ON public.borrowing_reminders FOR INSERT WITH CHECK (true);
CREATE POLICY "Reminders updatable" ON public.borrowing_reminders FOR UPDATE USING (true);
CREATE POLICY "Reminders deletable" ON public.borrowing_reminders FOR DELETE USING (true);
