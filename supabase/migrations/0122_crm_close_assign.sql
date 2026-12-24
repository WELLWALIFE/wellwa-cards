-- CRM, three gaps against Odoo CRM (owner, 24 Dec 2026). Additive; safe to run twice.
-- 1. A deal's "should close by" day.
alter table public.leads add column if not exists close_on date;
create index if not exists leads_close_on_idx on public.leads (owner_id, close_on) where close_on is not null;

-- 2. Who gets a new lead: owner_prefs.crm->'assign_rules' = [{ source, city, agent }], the first rule that fits wins
--    (source: the word is inside the lead's source; city: the same name, case and spaces ignored). A lead that fits no rule
--    goes by turn as before, if round-robin is on. The rest of this function is unchanged from 0069.
create or replace function public.crm_new_lead_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_prefs jsonb; v_agent uuid;
begin
  select coalesce(crm, '{}'::jsonb) into v_prefs from public.owner_prefs where owner_id = new.owner_id;
  if v_prefs is null then return new; end if;
  if new.assigned_to is null and jsonb_typeof(v_prefs->'assign_rules') = 'array' then
    select a.agent_user_id into v_agent
      from jsonb_array_elements(v_prefs->'assign_rules') with ordinality as r(rule, n)
      join public.crm_agents a on a.owner_id = new.owner_id and a.active and a.agent_user_id is not null and a.agent_user_id::text = r.rule->>'agent'
     where (coalesce(r.rule->>'source', '') <> '' or coalesce(r.rule->>'city', '') <> '')
       and (coalesce(r.rule->>'source', '') = '' or position(lower(r.rule->>'source') in lower(coalesce(new.source, ''))) > 0)
       and (coalesce(r.rule->>'city', '') = '' or lower(btrim(coalesce(new.city, ''))) = lower(btrim(r.rule->>'city')))
     order by r.n
     limit 1;
    if v_agent is not null then
      update public.leads set assigned_to = v_agent where id = new.id;
      insert into public.lead_events (owner_id, lead_id, kind, text) values (new.owner_id, new.id, 'assign', 'Assigned automatically (rule: source / city)');
    end if;
  end if;
  -- round-robin among joined, active agents: the one who got a lead longest ago (or never) is next
  if v_agent is null and coalesce((v_prefs->>'round_robin')::boolean, false) and new.assigned_to is null then
    select a.agent_user_id into v_agent
      from public.crm_agents a
      left join lateral (select max(l.created_at) as last_at from public.leads l where l.owner_id = new.owner_id and l.assigned_to = a.agent_user_id) x on true
     where a.owner_id = new.owner_id and a.active and a.agent_user_id is not null and a.role = 'agent'
     order by x.last_at nulls first, a.created_at
     limit 1;
    if v_agent is not null then
      update public.leads set assigned_to = v_agent where id = new.id;
      insert into public.lead_events (owner_id, lead_id, kind, text) values (new.owner_id, new.id, 'assign', 'Assigned automatically (round-robin)');
    end if;
  end if;
  if coalesce((v_prefs->>'auto_task_new_lead')::boolean, false) and new.status = 'new' then
    insert into public.crm_tasks (owner_id, lead_id, assigned_to, created_by, kind, title, due_at, source)
    values (new.owner_id, new.id, coalesce(v_agent, new.assigned_to), null, 'call', 'New lead — call now', now() + interval '10 minutes', 'auto');
  end if;
  return new;
end $$;

select 'crm close day and lead rules ready' as status;
