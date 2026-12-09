-- Asset storage: bytes move to a private Supabase Storage bucket, rows keep metadata only.
alter table assets alter column b64 set default '';
alter table assets add column if not exists sha256 text;
alter table assets add column if not exists src_sha256 text;
alter table assets add column if not exists size int;
alter table assets add column if not exists width int;
alter table assets add column if not exists height int;
create index if not exists assets_src on assets(tenant_id, src_sha256);
create index if not exists assets_project on assets(project_id);

-- Private bucket: no public URLs, only the server (service role) reads and writes; 10 MB per file, images only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('assets', 'assets', false, 10485760, array['image/webp','image/jpeg','image/png','image/gif','image/avif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
