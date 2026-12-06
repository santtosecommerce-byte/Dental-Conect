-- Foto do paciente: armazenamento PRIVADO, só com autorização de imagem (consents.kind = 'imagem').
alter table patients add column if not exists foto_path text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pacientes-fotos', 'pacientes-fotos', false, 2097152, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- Leitura: quem atende o paciente (admin, recepção, dentista)
create policy foto_read on storage.objects for select to authenticated
  using (bucket_id = 'pacientes-fotos' and current_role_name() in ('admin','recepcionista','dentista'));
-- Gravação, troca e remoção: admin e recepção
create policy foto_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'pacientes-fotos' and current_role_name() in ('admin','recepcionista'));
create policy foto_update on storage.objects for update to authenticated
  using (bucket_id = 'pacientes-fotos' and current_role_name() in ('admin','recepcionista'))
  with check (bucket_id = 'pacientes-fotos' and current_role_name() in ('admin','recepcionista'));
create policy foto_delete on storage.objects for delete to authenticated
  using (bucket_id = 'pacientes-fotos' and current_role_name() in ('admin','recepcionista'));
