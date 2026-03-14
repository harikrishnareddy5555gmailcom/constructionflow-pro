
ALTER TABLE public.equipment_rentals ADD COLUMN IF NOT EXISTS paid_by_partner_id uuid REFERENCES public.partners(id);
ALTER TABLE public.rental_payments ADD COLUMN IF NOT EXISTS paid_by_partner_id uuid REFERENCES public.partners(id);
