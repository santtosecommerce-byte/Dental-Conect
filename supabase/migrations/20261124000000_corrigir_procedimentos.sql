-- Correção e anulação de procedimentos sem apagar o prontuário.
-- Corrigir: cria um registro novo ligado ao anterior (supersedes) e marca o antigo como substituído.
-- Anular: marca como anulado, com motivo, responsável e data. Nada é apagado.

alter table clinical_entries add column if not exists status text not null default 'ativo'
  check (status in ('ativo','substituido','anulado'));
alter table clinical_entries add column if not exists motivo text;
alter table clinical_entries add column if not exists alterado_por uuid references profiles(id);
alter table clinical_entries add column if not exists alterado_em timestamptz;

-- Trigger: impede apagar e impede alterar o conteúdo clínico. Só o status pode mudar, de ativo para substituído ou anulado.
create or replace function block_clinical_changes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Registros clínicos não podem ser apagados. Use a anulação com motivo.';
  end if;
  if (new.patient_id, new.appointment_id, new.professional_id, new.procedure_id, new.performed_at,
      new.evolution, new.notes, new.amount, new.tooth, new.supersedes, new.created_at, new.created_by)
     is distinct from
     (old.patient_id, old.appointment_id, old.professional_id, old.procedure_id, old.performed_at,
      old.evolution, old.notes, old.amount, old.tooth, old.supersedes, old.created_at, old.created_by) then
    raise exception 'Registros clínicos não podem ser alterados. Crie uma correção.';
  end if;
  if old.status = new.status then return new; end if;
  if old.status = 'ativo' and new.status in ('substituido','anulado') then return new; end if;
  raise exception 'Mudança de status não permitida.';
end $$;

-- Permissão de atualização apenas para dentista e administrador (o trigger controla o que pode mudar).
drop policy if exists ce_update on clinical_entries;
create policy ce_update on clinical_entries for update
  using (current_role_name() in ('admin','dentista'))
  with check (current_role_name() in ('admin','dentista'));

create or replace function corrigir_procedimento(
  p_id uuid, p_procedure uuid, p_performed timestamptz, p_tooth text,
  p_amount numeric, p_evolution text, p_professional uuid, p_motivo text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_old clinical_entries; v_new uuid;
begin
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Informe o motivo da correção.'; end if;
  select * into v_old from clinical_entries where id = p_id;
  if not found then raise exception 'Procedimento não encontrado.'; end if;
  if v_old.status <> 'ativo' then raise exception 'Só é possível corrigir um procedimento ativo.'; end if;
  insert into clinical_entries (patient_id, professional_id, procedure_id, performed_at, evolution, amount, tooth, supersedes, created_by, status)
  values (v_old.patient_id, p_professional, p_procedure, p_performed, nullif(btrim(p_evolution), ''), p_amount, p_tooth, p_id, auth.uid(), 'ativo')
  returning id into v_new;
  update clinical_entries set status = 'substituido', motivo = p_motivo, alterado_por = auth.uid(), alterado_em = now()
  where id = p_id;
  return v_new;
end $$;

create or replace function anular_procedimento(p_id uuid, p_motivo text)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Informe o motivo da anulação.'; end if;
  update clinical_entries set status = 'anulado', motivo = p_motivo, alterado_por = auth.uid(), alterado_em = now()
  where id = p_id and status = 'ativo';
  if not found then raise exception 'Procedimento não encontrado ou já alterado.'; end if;
end $$;
