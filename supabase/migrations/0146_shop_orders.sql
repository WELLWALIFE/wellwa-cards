-- 0146: online payment in the cart of a customer's website (28 Dec 2026; the biggest thing missing in the comparison with 22 other apps).
-- The visitor pays the SHOP's own Razorpay account (src/lib/merchant-pay.ts, the keys the bills already use); Shubhora never holds the money.
-- Two things need a place:
--  · the shop's switch, one for each website. Off for everybody until the owner switches it on (Bills & accounts → Settings → Online payment);
--  · the order a visitor began to pay: what was bought at which price (the server's own, from the shop's products), the payment page made for
--    it, and whether it is paid. The customer's receipt (/wo/<id>?t=<token>) is drawn from this row.
-- Read and written only by the server (service key). Safe to run more than once. Until it is run nothing changes: no website shows the
-- button, the settings page does not show the switch, and the payment route says that this shop takes no payment here.

-- A column and not a field in cards.data, for the reason of 0085: the owner's app writes the whole data JSON on every publish and would drop it.
alter table public.cards add column if not exists cart_pay boolean not null default false;
comment on column public.cards.cart_pay is 'Online payment in the website''s cart, switched on by the owner; src/lib/shop-pay-server.ts';

create or replace function public.cards_keep_cart_pay() returns trigger
language plpgsql as $$
begin
  if new.cart_pay is distinct from old.cart_pay and coalesce(auth.role(), '') <> 'service_role' then
    new.cart_pay := old.cart_pay;
  end if;
  return new;
end $$;
drop trigger if exists cards_keep_cart_pay on public.cards;
create trigger cards_keep_cart_pay before update on public.cards
  for each row execute function public.cards_keep_cart_pay();

create table if not exists public.shop_orders (
  id          uuid primary key default gen_random_uuid(),
  token       text not null,                              -- in the receipt's link; with the id it is the only key to it
  owner_id    uuid not null references public.profiles(id) on delete cascade,
  card_id     uuid references public.cards(id) on delete set null,
  code        text not null,                              -- "W-7K2M9Q": what the customer and the shop both read
  cart_key    text not null,                              -- the visitor's cart, made up by their browser: one cart has one open payment
  shop        text not null default '',                   -- the shop's name on that day
  lines       jsonb not null,                             -- [{ name, qty, price, paise }]: price as written, paise for the whole line
  total_paise bigint not null check (total_paise >= 100),
  status      text not null default 'open' check (status in ('open', 'paid', 'void')),
  name        text not null default '',
  phone       text not null default '',
  address     text not null default '',
  note        text not null default '',
  lang        text not null default 'hi' check (lang in ('hi', 'en')),
  test        boolean not null default false,             -- a test key: no real money
  link_id     text not null default '',
  link_url    text not null default '',
  link_until  timestamptz,                                -- after this nobody can pay on the link any more
  payment_id  text not null default '',
  paid_paise  bigint not null default 0,
  method      text not null default '',
  paid_at     timestamptz,
  told_at     timestamptz,                                -- somebody is writing the shop's list and telling the owner since then
  recorded_at timestamptz,                                -- that is done
  lead_id     uuid,                                       -- the row in the shop's customers (no foreign key: the owner may delete it there)
  check_at    timestamptz,                                -- when Razorpay is asked again; null = nothing left to ask
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
-- The locks against paying twice and against writing twice.
create unique index if not exists shop_orders_open_cart_idx on public.shop_orders (cart_key) where status = 'open';
create unique index if not exists shop_orders_link_idx on public.shop_orders (link_id) where link_id <> '';
create unique index if not exists shop_orders_payment_idx on public.shop_orders (payment_id) where payment_id <> '';
create index if not exists shop_orders_check_idx on public.shop_orders (check_at) where check_at is not null;
create index if not exists shop_orders_owner_idx on public.shop_orders (owner_id, created_at desc);
create index if not exists shop_orders_cart_idx on public.shop_orders (cart_key);

alter table public.shop_orders enable row level security;
revoke all on public.shop_orders from anon, authenticated;
grant select, insert, update, delete on public.shop_orders to service_role;

-- Back to before: drop trigger if exists cards_keep_cart_pay on public.cards; drop function if exists public.cards_keep_cart_pay();
--                 alter table public.cards drop column if exists cart_pay; drop table if exists public.shop_orders;
