-- Categoria do procedimento, gravada em cada registro clínico (vinculada ao paciente e ao atendimento).
alter table clinical_entries add column if not exists categoria_proc text;
alter table clinical_entries drop constraint if exists ce_categoria_proc_check;
alter table clinical_entries add constraint ce_categoria_proc_check check (
  categoria_proc is null or categoria_proc in ('AVALIAÇÃO', 'RESTAURAÇÃO', 'LIMPEZA', 'MANUTENÇÃO ORTO.', 'CANAL', 'CLAREAMENTO', 'EXTRAÇÃO', 'IMPLANTE UNT.', 'PRÓTESE PPR', 'PRÓTESE PT', 'IMPLANTE TIPO PROTOCOLO'));

-- A categoria passa a fazer parte do conteúdo clínico imutável (não pode ser alterada após salvar).
create or replace function block_clinical_changes() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Registros clínicos não podem ser apagados. Use a anulação com motivo.';
  end if;
  if (new.patient_id, new.appointment_id, new.professional_id, new.procedure_id, new.performed_at,
      new.evolution, new.notes, new.amount, new.tooth, new.categoria_proc, new.supersedes, new.created_at, new.created_by)
     is distinct from
     (old.patient_id, old.appointment_id, old.professional_id, old.procedure_id, old.performed_at,
      old.evolution, old.notes, old.amount, old.tooth, old.categoria_proc, old.supersedes, old.created_at, old.created_by) then
    raise exception 'Registros clínicos não podem ser alterados. Crie uma correção.';
  end if;
  if old.status = new.status then return new; end if;
  if old.status = 'ativo' and new.status in ('substituido','anulado') then return new; end if;
  raise exception 'Mudança de status não permitida.';
end $$;

-- Correção: recebe a categoria e copia a anterior caso não seja informada.
drop function if exists corrigir_procedimento(uuid, uuid, timestamptz, text, numeric, text, uuid, text);
create or replace function corrigir_procedimento(
  p_id uuid, p_procedure uuid, p_performed timestamptz, p_tooth text,
  p_amount numeric, p_evolution text, p_professional uuid, p_motivo text, p_categoria text default null)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_old clinical_entries; v_new uuid; v_cat text;
begin
  if coalesce(btrim(p_motivo), '') = '' then raise exception 'Informe o motivo da correção.'; end if;
  select * into v_old from clinical_entries where id = p_id;
  if not found then raise exception 'Procedimento não encontrado.'; end if;
  if v_old.status <> 'ativo' then raise exception 'Só é possível corrigir um procedimento ativo.'; end if;
  v_cat := coalesce(p_categoria, v_old.categoria_proc);
  if v_cat is null then raise exception 'Escolha a categoria do procedimento.'; end if;
  insert into clinical_entries (patient_id, professional_id, procedure_id, performed_at, evolution, amount, tooth, categoria_proc, supersedes, created_by, status)
  values (v_old.patient_id, p_professional, p_procedure, p_performed, nullif(btrim(p_evolution), ''), p_amount, p_tooth, v_cat, p_id, auth.uid(), 'ativo')
  returning id into v_new;
  update clinical_entries set status = 'substituido', motivo = p_motivo, alterado_por = auth.uid(), alterado_em = now()
  where id = p_id;
  return v_new;
end $$;
