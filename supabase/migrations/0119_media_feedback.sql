-- "How was it?" under a finished video (Dec 2026): loved / ok / slow / quality. Written by PATCH /api/media/jobs.
alter table public.media_jobs add column if not exists feedback text check (feedback in ('loved','ok','slow','quality'));
alter table public.media_jobs add column if not exists feedback_at timestamptz;
