-- Registro dos envios de WhatsApp feitos pela recepção (nível 1: abertura manual da conversa).
create table whatsapp_envios (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null references appointments(id) on delete cascade,
  modelo text not null check (modelo in ('lembrete','confirmacao','reagendamento')),
  enviado_por uuid references profiles(id) default auth.uid(),
  enviado_em timestamptz not null default now()
);
create index on whatsapp_envios (appointment_id, modelo);
create trigger audit_whatsapp_envios after insert on whatsapp_envios
  for each row execute function log_audit();

alter table whatsapp_envios enable row level security;
create policy wa_read on whatsapp_envios for select
  using (current_role_name() in ('admin','recepcionista'));
create policy wa_insert on whatsapp_envios for insert
  with check (current_role_name() in ('admin','recepcionista') and enviado_por = auth.uid());
-- Sem update nem delete: o histórico de envios não pode ser alterado.
