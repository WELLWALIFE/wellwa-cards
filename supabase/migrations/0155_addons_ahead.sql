-- 0155: the add-ons of 29 Dec 2026 that need a place (the comparison with Canva, Scalio, Postly, Hootsuite, Google, Wix/Dukaan, Zoho:
-- "हर field में advance"). Safe to run more than once. Until it is run nothing changes: the checklist page says it is not switched on yet,
-- and no website shows a coupon box or a delivery line.

-- 1. The CA's questions for the shop at the end of the year (lib/books-checklist.ts): one row a question a year, the owner's or the CA's
--    answer written over the one before; who changed what stays in ms_book_trace. Read and written only by the server (service key)
--    after the workspace check, like the other books tables (0144).
create table if not exists public.ms_book_checks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  fy integer not null,                                        -- 2026 = the year April 2026 to March 2027
  key text not null check (length(key) between 1 and 40),     -- the question's key in lib/books-checklist.ts
  a text not null default '' check (a in ('', 'yes', 'no')),
  text text not null default '' check (length(text) <= 600),
  by_id uuid,
  by_name text not null default '',
  ca boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (owner_id, fy, key)
);
alter table public.ms_book_checks enable row level security;
revoke all on public.ms_book_checks from anon, authenticated;
grant select, insert, update, delete on public.ms_book_checks to service_role;

-- 2. Coupon codes and delivery charge rules of a website's cart (lib/cart-rules.ts; Dukaan's best). A column and not a field in cards.data,
--    for the reason of 0085 and 0146: the owner's app writes the whole data JSON on every publish and would drop it. Only the server (service
--    key) changes it, through the owner's settings route; the public read of the card puts it on card.site.cartRules.
--    null = no rules: no coupon box, no delivery line — every website as before.
alter table public.cards add column if not exists cart_rules jsonb;
comment on column public.cards.cart_rules is 'Coupon codes and delivery charge rules of the website cart (lib/cart-rules.ts); written by the server only';

create or replace function public.cards_keep_cart_rules() returns trigger
language plpgsql as $$
begin
  if new.cart_rules is distinct from old.cart_rules and coalesce(auth.role(), '') <> 'service_role' then
    new.cart_rules := old.cart_rules;
  end if;
  return new;
end $$;
drop trigger if exists cards_keep_cart_rules on public.cards;
create trigger cards_keep_cart_rules before update on public.cards
  for each row execute function public.cards_keep_cart_rules();
