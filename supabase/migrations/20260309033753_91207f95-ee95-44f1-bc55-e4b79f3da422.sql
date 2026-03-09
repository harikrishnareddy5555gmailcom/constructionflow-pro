
ALTER TABLE public.borrowings DROP CONSTRAINT borrowings_type_check;
ALTER TABLE public.borrowings ADD CONSTRAINT borrowings_type_check CHECK (type = ANY (ARRAY['loan', 'credit-card', 'personal']));
