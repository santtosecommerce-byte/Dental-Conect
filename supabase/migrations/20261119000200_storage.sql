-- Bucket privado para fotos, radiografias e documentos clínicos.
insert into storage.buckets (id, name, public, file_size_limit)
values ('clinical-files', 'clinical-files', false, 20971520)
on conflict (id) do nothing;

-- Somente dentista e administrador leem e enviam arquivos clínicos.
-- Não há política de DELETE: arquivos clínicos não são apagados silenciosamente.
drop policy if exists "clinical files read" on storage.objects;
create policy "clinical files read" on storage.objects for select to authenticated
  using (bucket_id = 'clinical-files' and current_role_name() in ('admin','dentista'));

drop policy if exists "clinical files insert" on storage.objects;
create policy "clinical files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'clinical-files' and current_role_name() in ('admin','dentista'));
