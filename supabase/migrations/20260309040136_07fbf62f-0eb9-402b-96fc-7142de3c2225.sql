-- Add audit tracking columns to expenses, payments, money_transfers, borrowings
ALTER TABLE public.expenses
  ADD COLUMN added_by TEXT,
  ADD COLUMN edited_by TEXT,
  ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.payments
  ADD COLUMN added_by TEXT,
  ADD COLUMN edited_by TEXT,
  ADD COLUMN edited_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE public.money_transfers
  ADD COLUMN added_by TEXT;

ALTER TABLE public.borrowings
  ADD COLUMN added_by TEXT;