-- Products list: each product's own button words and the colours / sizes it comes in (Website edit → Products / Services, part 3).
-- Until this runs the Products screen simply does not show the two fields; nothing else changes.
alter table public.poster_products add column if not exists cta_label text not null default '';
alter table public.poster_products add column if not exists variants jsonb not null default '[]'::jsonb;
