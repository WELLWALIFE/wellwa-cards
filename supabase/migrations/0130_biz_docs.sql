-- Documents register: the paper itself, kept as a file (owner, 25 Dec 2026: "papers from a photo").
-- A PRIVATE store: a licence, an agreement or an ID must not sit behind a public link. Files are written and read only by the server
-- with the service key (src/app/api/biz/paper/route.ts), each under its owner's own folder (<owner id>/<file>), and opened through a
-- link that works for five minutes. No policies on purpose: nobody but the service role reaches it.
-- Safe to run again.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('biz-docs', 'biz-docs', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
