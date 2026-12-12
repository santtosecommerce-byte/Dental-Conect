-- Mensagens futuras de WhatsApp (retorno após procedimento).
-- Nível 1: a mensagem fica AGENDADA. Não há envio automático aqui.
-- Só o registro manual "enviada" (após a data programada) é permitido pela recepção.

-- 1) Prazo de retorno por procedimento (em meses)
alter table procedures add column if not exists prazo_retorno_meses int
  check (prazo_retorno_meses between 1 and 60);

-- 2) Mensagens programadas
create table mensagens_programadas (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references patients(id) on delete cascade,
  entry_id uuid not null references clinical_entries(id) on delete cascade,
  tipo text not null default 'retorno' check (tipo in ('retorno')),
  texto text not null check (length(trim(texto)) > 0 and length(texto) <= 1000),
  agendada_para timestamptz not null,
  status text not null default 'agendada'
    check (status in ('agendada','enviada','falha','cancelada')),
  criada_por uuid references profiles(id) default auth.uid(),
  criada_em timestamptz not null default now(),
  alterada_em timestamptz not null default now(),
  enviada_em timestamptz,
  canal text check (canal in ('manual','api')),
  falha_motivo text,
  provedor_status text
);
-- Evita duplicidade: no máximo uma mensagem agendada por atendimento
create unique index mensagens_um_agendamento_por_atendimento
  on mensagens_programadas (entry_id) where status = 'agendada';
create index on mensagens_programadas (agendada_para);

-- Mantém alterada_em e impede mudanças fora das regras
create or replace function mensagens_programadas_regras() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    new.alterada_em := now();
    if old.status <> 'agendada' then
      raise exception 'Mensagem já processada (%) não pode ser alterada', old.status;
    end if;
    if new.status = 'enviada' then
      -- só depois da data programada e com registro de envio
      if new.agendada_para > now() then
        raise exception 'Mensagem só pode ser marcada como enviada após a data programada';
      end if;
      if new.enviada_em is null then new.enviada_em := now(); end if;
    end if;
  end if;
  return new;
end $$;
create trigger mensagens_regras before insert or update on mensagens_programadas
  for each row execute function mensagens_programadas_regras();
create trigger audit_mensagens_programadas after insert or update on mensagens_programadas
  for each row execute function log_audit();

alter table mensagens_programadas enable row level security;
create policy msg_read on mensagens_programadas for select
  using (current_role_name() in ('admin','recepcionista'));
create policy msg_insert on mensagens_programadas for insert
  with check (current_role_name() in ('admin','recepcionista')
    and criada_por = auth.uid()
    and exists (select 1 from consents c
      where c.patient_id = mensagens_programadas.patient_id
        and c.kind = 'whatsapp_lembrete' and c.granted and c.revoked_at is null));
create policy msg_update on mensagens_programadas for update
  using (current_role_name() in ('admin','recepcionista'))
  with check (current_role_name() in ('admin','recepcionista'));
create policy msg_lic_insert on mensagens_programadas as restrictive for insert with check (licenca_ok());
create policy msg_lic_update on mensagens_programadas as restrictive for update using (licenca_ok()) with check (licenca_ok());
-- Sem delete: cancelar muda o status para 'cancelada' e mantém o histórico.
