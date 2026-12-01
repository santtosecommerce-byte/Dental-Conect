-- Solicitação de nota fiscal por procedimento. Emissão feita pela contabilidade.
-- Uma solicitação ativa por procedimento. Os dados ficam congelados no momento da solicitação.
create table solicitacoes_nota (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references clinical_entries(id),
  patient_id uuid not null references patients(id),
  status text not null default 'solicitada' check (status in ('solicitada','enviada','emitida','cancelada')),
  dados jsonb not null,
  observacao text check (observacao is null or length(observacao) <= 300),
  solicitado_por uuid references profiles(id) default auth.uid(),
  solicitado_em timestamptz not null default now(),
  enviado_em timestamptz,
  nf_numero text,
  nf_emitida_em date,
  cancelado_motivo text,
  atualizado_em timestamptz not null default now()
);
create unique index solicitacao_ativa_unica on solicitacoes_nota (entry_id) where status <> 'cancelada';
create index on solicitacoes_nota (patient_id, solicitado_em desc);

create function nf_guard() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'Solicitações de nota não podem ser apagadas.'; end if;
  if (new.entry_id, new.patient_id, new.dados, new.solicitado_por, new.solicitado_em)
     is distinct from (old.entry_id, old.patient_id, old.dados, old.solicitado_por, old.solicitado_em) then
    raise exception 'Os dados da solicitação são fixos. Crie uma nova solicitação se precisar.';
  end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger nf_guard_trg before update or delete on solicitacoes_nota
  for each row execute function nf_guard();

create trigger audit_solicitacoes_nota after insert or update on solicitacoes_nota
  for each row execute function log_audit();

alter table solicitacoes_nota enable row level security;
-- Somente administrador: os dados contêm CPF e endereço.
create policy nf_admin_read on solicitacoes_nota for select using (current_role_name() = 'admin');
create policy nf_admin_insert on solicitacoes_nota for insert
  with check (current_role_name() = 'admin' and solicitado_por = auth.uid());
create policy nf_admin_update on solicitacoes_nota for update
  using (current_role_name() = 'admin') with check (current_role_name() = 'admin');
