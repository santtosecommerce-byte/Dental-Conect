-- Rascunhos de campanha gerados com apoio do Muse. Nenhum envio nesta etapa.
create table marketing_campaigns (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(btrim(nome)) between 1 and 120),
  objetivo text not null,
  tratamento text,
  assunto text,
  corpo text,
  cta text,
  status text not null default 'rascunho' check (status in ('rascunho','aprovada','arquivada')),
  criado_por uuid references profiles(id) default auth.uid(),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on marketing_campaigns (criado_em desc);

create trigger marketing_touch before update on marketing_campaigns
  for each row execute function touch_updated();
create trigger audit_marketing_campaigns after insert or update on marketing_campaigns
  for each row execute function log_audit();

alter table marketing_campaigns enable row level security;
-- Somente administrador. Sem DELETE: campanhas são arquivadas.
create policy mk_admin_read on marketing_campaigns for select using (current_role_name() = 'admin');
create policy mk_admin_insert on marketing_campaigns for insert
  with check (current_role_name() = 'admin' and criado_por = auth.uid());
create policy mk_admin_update on marketing_campaigns for update
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');
