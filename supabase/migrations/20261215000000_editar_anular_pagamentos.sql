-- Editar, anular e estornar cobranças (Pagamentos).
-- Nada é excluído: anular muda o status para 'cancelado' (exibido como "Anulado").
-- Cobrança com recebimento não pode ser editada nem anulada direto: antes é preciso estornar.
-- Toda alteração fica no histórico de auditoria (trigger audit_payments) e o motivo é guardado na cobrança.

alter table payments add column if not exists motivo_ajuste text;
alter table payments add column if not exists ajustado_em timestamptz;

create or replace function _pagamento_pode_ajustar() returns void
language plpgsql as $$
begin
  if not licenca_ok() then raise exception 'Licença inativa: o sistema está somente leitura.'; end if;
  if current_role_name() not in ('admin','recepcionista') then raise exception 'Sem permissão para alterar cobranças.'; end if;
end $$;

-- Edita valor e vencimento de uma cobrança pendente. Não cria cobrança nova.
create or replace function editar_cobranca(p_id uuid, p_valor numeric, p_vencimento date)
returns void language plpgsql security definer set search_path = public as $$
declare v payments; v_taxa numeric; v_liq numeric;
begin
  perform _pagamento_pode_ajustar();
  select * into v from payments where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if v.status = 'cancelado' then raise exception 'Cobrança anulada não pode ser editada.'; end if;
  if v.amount_paid > 0 then raise exception 'Esta cobrança já tem recebimento. Estorne o recebimento antes de editar.'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'Informe um valor maior que zero.'; end if;
  v_taxa := case when v.method = 'Crédito' then round(p_valor * coalesce(v.taxa_percentual, 0) / 100 + coalesce(v.taxa_valor, 0), 2) else 0 end;
  v_liq := greatest(0, p_valor - v_taxa);
  update payments set amount_due = p_valor, due_date = p_vencimento,
    valor_parcela = round(p_valor / greatest(1, coalesce(parcelas, 1)), 2), valor_liquido = v_liq,
    ajustado_em = now()
  where id = p_id;
end $$;

-- Anula uma cobrança lançada por engano ou que não será cobrada. Exige motivo.
create or replace function anular_cobranca(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v payments;
begin
  perform _pagamento_pode_ajustar();
  if p_motivo is null or length(trim(p_motivo)) < 3 then raise exception 'Informe o motivo da anulação.'; end if;
  select * into v from payments where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if v.status = 'cancelado' then return; end if;
  if v.amount_paid > 0 then raise exception 'Esta cobrança já tem recebimento. Estorne o recebimento antes de anular.'; end if;
  update payments set status = 'cancelado', motivo_ajuste = trim(p_motivo), ajustado_em = now() where id = p_id;
end $$;

-- Estorno de um recebimento: a cobrança volta a pendente e o valor sai dos totais recebidos.
-- O histórico permanece na auditoria, com o motivo informado.
create or replace function estornar_recebimento(p_id uuid, p_motivo text)
returns void language plpgsql security definer set search_path = public as $$
declare v payments;
begin
  perform _pagamento_pode_ajustar();
  if p_motivo is null or length(trim(p_motivo)) < 3 then raise exception 'Informe o motivo do estorno.'; end if;
  select * into v from payments where id = p_id for update;
  if not found then raise exception 'Cobrança não encontrada.'; end if;
  if v.status = 'cancelado' then raise exception 'Cobrança anulada não tem recebimento a estornar.'; end if;
  if v.amount_paid <= 0 then raise exception 'Não há recebimento a estornar.'; end if;
  update payments set amount_paid = 0, status = 'pendente', paid_at = null,
    due_date = coalesce(due_date, current_date), motivo_ajuste = trim(p_motivo), ajustado_em = now()
  where id = p_id;
end $$;
