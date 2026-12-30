-- Units and part quantities (final review, Dec 2026): an item can be sold by weight, length or volume ("1.5 kg", "2.25 m").
-- ms_items.unit is the government's unit code (lib/gst-files.ts UNITS: KGS, MTR, LTR ...); '' = pieces, as every item was.
-- The counts become numbers with three decimals. Every count that was a whole number stays the same number.
-- Run BEFORE the code that sends part quantities; the old code keeps working after it (whole numbers fit).
begin;

alter table public.ms_items add column if not exists unit text not null default '';
alter table public.ms_items alter column qty type numeric(14,3), alter column low_qty type numeric(14,3);
alter table public.ms_store_qty alter column qty type numeric(14,3);
alter table public.ms_batches alter column qty type numeric(14,3);

-- The three "add to the count" functions took whole numbers. One function per name: the old ones go, or a call would be ambiguous.
drop function if exists public.ms_qty_add(uuid, uuid, integer, bigint);
create or replace function public.ms_qty_add(p_owner uuid, p_item uuid, p_delta numeric, p_cost bigint default null)
returns numeric language sql security definer set search_path = public as $$
  update public.ms_items
     set qty = qty + p_delta, cost_paise = coalesce(p_cost, cost_paise), updated_at = now()
   where id = p_item and owner_id = p_owner
  returning qty;
$$;
revoke all on function public.ms_qty_add(uuid, uuid, numeric, bigint) from public, anon, authenticated;
grant execute on function public.ms_qty_add(uuid, uuid, numeric, bigint) to service_role;

drop function if exists public.ms_store_qty_add(uuid, uuid, text, integer);
create or replace function public.ms_store_qty_add(p_owner uuid, p_item uuid, p_store text, p_delta numeric)
returns numeric language sql security definer set search_path = public as $$
  insert into public.ms_store_qty (owner_id, item_id, store, qty) values (p_owner, p_item, p_store, p_delta)
  on conflict (owner_id, item_id, store) do update set qty = public.ms_store_qty.qty + excluded.qty, updated_at = now()
  returning qty;
$$;
revoke all on function public.ms_store_qty_add(uuid, uuid, text, numeric) from public, anon, authenticated;
grant execute on function public.ms_store_qty_add(uuid, uuid, text, numeric) to service_role;

drop function if exists public.ms_batch_qty_add(uuid, uuid, integer);
create or replace function public.ms_batch_qty_add(p_owner uuid, p_batch uuid, p_delta numeric)
returns numeric language sql security definer set search_path = public as $$
  update public.ms_batches set qty = qty + p_delta where id = p_batch and owner_id = p_owner returning qty;
$$;
revoke all on function public.ms_batch_qty_add(uuid, uuid, numeric) from public, anon, authenticated;
grant execute on function public.ms_batch_qty_add(uuid, uuid, numeric) to service_role;

commit;
notify pgrst, 'reload schema';
