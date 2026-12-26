-- 0134b — Team rules as narrow as the role (26 Dec 2026). NOT part of 0134: RUN ONLY AFTER THE TEST LIST BELOW.
-- Safe to run more than once.
--
-- Today (0035 / 0036):
--   - a team member with the role "agent" may read EVERY WhatsApp message of the business and read / write the timeline of EVERY
--     customer straight from the database, though the screens show only the customers given to them;
--   - a "manager" may read the whole team table, with the join codes of invites nobody has used yet.
-- After this file:
--   - agent: the messages and the timeline of the customers assigned to them only; manager: all, as before;
--   - the team table: the owner, and each member's own row. (The manager's team list on the screen comes from the server with
--     the codes already removed: src/lib/crm-server.ts agentsFor.)
--
-- WHY IT IS A SECOND FILE: these screens read with the team member's OWN login, so a rule that is too narrow shows as an empty
-- chat, not as an error:
--   src/lib/crm-server.ts:43   the chat of one customer         (wa_messages by owner + phone)
--   src/lib/crm-server.ts:47   the timeline of one customer     (lead_events by lead)
--   src/lib/crm-server.ts:55   addEvent(): notes, calls, quotes, stage changes written to the timeline
--   src/lib/crm-server.ts:112  resolveScope(): the member's own row in crm_agents
-- The message rule matches a message to a customer by PHONE (wa_messages has no customer id): a message whose number is written
-- differently from the customer's row would disappear for an agent.
--
-- TEST LIST (on a copy, or live with one test business and two staff logins: one with "all customers", one without):
--   1. Agent login: open an ASSIGNED customer → the chat shows, old messages too; the timeline shows.
--   2. Agent login: add a note, log a call, send a message, change the stage → each appears in the timeline, no error.
--   3. Agent login: add a NEW customer and write a note on it at once (is the new customer assigned to the agent? if the note
--      fails here, this file needs the app to assign first).
--   4. Agent login: a customer taken away from the agent → no chat, no timeline.
--   5. Manager login ("all customers"): everything as before, and Team shows the members.
--   6. A person who joined the old way with a code: the same five steps.
--   7. Owner: nothing changes.
--   8. Speed: the CRM chat of a business with many messages opens as fast as before (the rule looks up leads by owner + phone).

-- ---------- messages ----------
drop policy if exists "agent reads wa_messages" on public.wa_messages;
create policy "agent reads wa_messages" on public.wa_messages for select using (
  public.crm_agent_of(owner_id) = 'manager'
  or (public.crm_agent_of(owner_id) = 'agent' and exists (
        select 1 from public.leads l
         where l.owner_id = wa_messages.owner_id and l.phone = wa_messages.phone and l.assigned_to = auth.uid())));
create index if not exists leads_owner_phone_idx on public.leads (owner_id, phone);

-- ---------- timeline ----------
drop policy if exists "agent lead_events" on public.lead_events;
create policy "agent lead_events" on public.lead_events for all
  using (
    public.crm_agent_of(owner_id) = 'manager'
    or (public.crm_agent_of(owner_id) = 'agent' and exists (
          select 1 from public.leads l where l.id = lead_events.lead_id and l.owner_id = lead_events.owner_id and l.assigned_to = auth.uid())))
  with check (
    public.crm_agent_of(owner_id) = 'manager'
    or (public.crm_agent_of(owner_id) = 'agent' and exists (
          select 1 from public.leads l where l.id = lead_events.lead_id and l.owner_id = lead_events.owner_id and l.assigned_to = auth.uid())));

-- ---------- team table: no join codes for a manager ----------
drop policy if exists "manager reads team" on public.crm_agents;

-- How to undo (the rules as they were):
--   drop policy if exists "agent reads wa_messages" on public.wa_messages;
--   create policy "agent reads wa_messages" on public.wa_messages for select using (public.crm_agent_of(owner_id) is not null);
--   drop policy if exists "agent lead_events" on public.lead_events;
--   create policy "agent lead_events" on public.lead_events for all using (public.crm_agent_of(owner_id) is not null) with check (public.crm_agent_of(owner_id) is not null);
--   create policy "manager reads team" on public.crm_agents for select using (public.crm_agent_of(owner_id) = 'manager');

notify pgrst, 'reload schema';
select '0134b staff rules ready' as status;
