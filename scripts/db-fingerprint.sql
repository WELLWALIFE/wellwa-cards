-- A short mark for every part of the structure (tables, columns, keys, indexes, row rules, triggers, functions, rights). Run it in the
-- Supabase SQL editor; `node scripts/db-drill.mjs <folder with PGlite>` prints the same nine lines for a database built from this folder's
-- files. A line that differs = something was changed by hand (or a file was not run): docs/BACKUP.md. It only reads.
with t as (select c.oid, c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname !~ '_backup_2026'),
x as (
  select 'column' k, t.relname::text nm, a.attname::text || ' ' || format_type(a.atttypid, a.atttypmod) || case when a.attnotnull then ' not null' else '' end || coalesce(' default ' || replace(pg_get_expr(d.adbin, d.adrelid), 'public.', ''), '') || a.attidentity::text || a.attgenerated::text v from t join pg_attribute a on a.attrelid = t.oid and a.attnum > 0 and not a.attisdropped left join pg_attrdef d on d.adrelid = t.oid and d.adnum = a.attnum
  union all select 'rule', t.relname, p.polname::text || ' ' || p.polcmd::text || ' ' || p.polpermissive::text || ' ' || coalesce((select string_agg(rolname, ',' order by rolname) from pg_roles where oid = any (p.polroles)), 'public') || ' ' || coalesce(replace(pg_get_expr(p.polqual, p.polrelid), 'public.', ''), '-') || ' ' || coalesce(replace(pg_get_expr(p.polwithcheck, p.polrelid), 'public.', ''), '-') from t join pg_policy p on p.polrelid = t.oid
  union all select 'locked', t.relname, c.relrowsecurity::text from t join pg_class c on c.oid = t.oid
  union all select 'trigger', t.relname, regexp_replace(replace(pg_get_triggerdef(g.oid), 'public.', ''), '\s+', ' ', 'g') || g.tgenabled::text from t join pg_trigger g on g.tgrelid = t.oid and not g.tgisinternal
  union all select 'check', t.relname, replace(pg_get_constraintdef(k.oid), 'public.', '') from t join pg_constraint k on k.conrelid = t.oid and k.contype <> 'n'
  union all select 'index', t.relname, regexp_replace(replace(pg_get_indexdef(i.indexrelid), 'public.', ''), '^CREATE (UNIQUE )?INDEX \S+ ', '\1') from t join pg_index i on i.indrelid = t.oid
  union all select 'function', p.proname, pg_get_function_identity_arguments(p.oid) || ' ' || p.prosecdef::text || ' ' || coalesce(array_to_string(p.proconfig, ','), '') || ' ' || md5(regexp_replace(p.prosrc, '\s+', '', 'g')) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  union all select 'may', p.proname, r.rolname::text || ' ' || has_function_privilege(r.oid, p.oid, 'execute')::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace cross join pg_roles r where n.nspname = 'public' and r.rolname in ('anon', 'authenticated')
  union all select 'grant', t.relname, r.rolname::text || ' ' || v || ' ' || has_table_privilege(r.oid, t.oid, v)::text from t cross join pg_roles r cross join unnest(array['select', 'insert', 'update', 'delete']) v where r.rolname in ('anon', 'authenticated')
)
select k as part, count(*)::int as n, left(md5(string_agg(nm || v, '|' order by nm collate "C", v collate "C")), 8) as mark from x group by k order by k;
