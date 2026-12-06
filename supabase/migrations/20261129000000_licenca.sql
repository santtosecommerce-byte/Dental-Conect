-- Licença do sistema, controlada pelo dono pelo SQL Editor.
-- Bloqueia APENAS gravações (cadastrar, agendar, cobrar, prontuário, IA).
-- Leitura e exportação continuam liberadas: a clínica não perde acesso aos próprios registros.
create table licenca (
  id int primary key default 1 check (id = 1),
  cliente text not null,
  ativa boolean not null default true,
  vence_em date,
  carencia_dias int not null default 0,
  mensagem text not null default 'Licença inativa. Entre em contato com o suporte para regularizar.',
  atualizado_em timestamptz not null default now()
);
insert into licenca (id, cliente) values (1, 'Dra. Ananda Faria Odontologia') on conflict (id) do nothing;

alter table licenca enable row level security;
create policy lic_read on licenca for select to authenticated using (true);
-- Sem insert/update/delete para usuários: só o dono altera, pelo SQL Editor.

create or replace function licenca_ok() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from licenca
    where id = 1 and ativa
      and (vence_em is null or current_date <= vence_em + carencia_dias)
  );
$$;

-- Restrições: valem junto com as regras existentes (RESTRICTIVE = todas precisam passar)
create policy lic_ins_patients on patients as restrictive for insert with check (licenca_ok());
create policy lic_upd_patients on patients as restrictive for update using (licenca_ok()) with check (licenca_ok());
create policy lic_ins_appointments on appointments as restrictive for insert with check (licenca_ok());
create policy lic_upd_appointments on appointments as restrictive for update using (licenca_ok()) with check (licenca_ok());
create policy lic_ins_payments on payments as restrictive for insert with check (licenca_ok());
create policy lic_upd_payments on payments as restrictive for update using (licenca_ok()) with check (licenca_ok());
create policy lic_ins_clinical on clinical_entries as restrictive for insert with check (licenca_ok());
create policy lic_ins_consents on consents as restrictive for insert with check (licenca_ok());
