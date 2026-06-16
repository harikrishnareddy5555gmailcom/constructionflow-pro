
-- Tighten INSERT policies on financial tables to admin OR manager only.
-- Supervisors retain SELECT (viewable) and can still INSERT work_logs.

DROP POLICY IF EXISTS "Bills insertable" ON public.bills;
CREATE POLICY "Bills insertable by admin or manager"
  ON public.bills FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager'));

DROP POLICY IF EXISTS "Payments insertable" ON public.payments;
CREATE POLICY "Payments insertable by admin or manager"
  ON public.payments FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager'));

DROP POLICY IF EXISTS "Money transfers insertable" ON public.money_transfers;
CREATE POLICY "Money transfers insertable by admin or manager"
  ON public.money_transfers FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager'));

DROP POLICY IF EXISTS "Ledger insertable" ON public.ledger_entries;
CREATE POLICY "Ledger insertable by admin or manager"
  ON public.ledger_entries FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'manager'));
