-- Cadastro público de dentistas (pedido de acesso). Aprovação é manual, pelo dono.
create table cadastros (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 3 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telefone text not null check (length(telefone) between 10 and 20),
  cro text not null check (cro ~ '^[0-9]{3,7}$'),
  uf_cro text not null check (uf_cro ~ '^[A-Z]{2}$'),
  doc_identidade text not null,
  doc_cro text not null,
  consentimento_lgpd boolean not null check (consentimento_lgpd = true),
  consentimento_em timestamptz not null default now(),
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado')),
  criado_em timestamptz not null default now()
);
alter table cadastros enable row level security;
-- Qualquer pessoa pode ENVIAR um pedido (somente como pendente). Ninguém lê pela API.
create policy cad_insert_publico on cadastros for insert to anon, authenticated
  with check (status = 'pendente');

-- Documentos em armazenamento PRIVADO, com limite de tamanho e tipos permitidos.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cadastro-docs', 'cadastro-docs', false, 5242880, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;
create policy cad_docs_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'cadastro-docs');
-- Sem permissão de leitura para anon: só o dono consulta os arquivos pelo painel do Supabase.
