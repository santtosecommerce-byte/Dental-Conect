-- 1) Novo procedimento: Pino + coroa (categoria PRÓTESE PT)
insert into procedures (name, default_minutes, default_price, active, categoria_proc)
select 'Pino + coroa', 60, 0, true, 'PRÓTESE PT'
where not exists (select 1 from procedures where lower(name) = 'pino + coroa' and active);

-- 2) Recebimento automático no cadastro do procedimento.
-- Se o procedimento é salvo com pagamento informado (p_recebido = true), a cobrança entra como RECEBIDA,
-- inclusive no crédito, com a forma e as parcelas já preenchidas. Sem pagamento, fica PENDENTE.
drop function if exists gravar_cobranca_procedimento(uuid, numeric, text, int, numeric, numeric);

create or replace function gravar_cobranca_procedimento(
  p_entry uuid, p_amount numeric, p_method text, p_parcelas int default 1,
  p_taxa_pct numeric default 0, p_taxa_valor numeric default 0, p_recebido boolean default true)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_entry clinical_entries; v_pay payments; v_taxa numeric; v_liq numeric; v_pago boolean; v_id uuid; v_parc int;
begin
  if not licenca_ok() then raise exception 'Licença inativa: o sistema está somente leitura.'; end if;
  if current_role_name() not in ('admin','dentista','recepcionista') then raise exception 'Sem permissão para lançar no financeiro.'; end if;
  select * into v_entry from clinical_entries where id = p_entry;
  if not found or v_entry.status <> 'ativo' then raise exception 'Procedimento não encontrado ou já alterado.'; end if;
  if p_amount is null or p_amount <= 0 then return null; end if;
  if p_method is not null and p_method not in ('Dinheiro','Pix','Débito','Crédito') then raise exception 'Forma de pagamento inválida.'; end if;
  if coalesce(p_recebido, true) and p_method is null then raise exception 'Escolha a forma de pagamento do recebimento.'; end if;

  v_pago := coalesce(p_recebido, true);
  v_parc := case when p_method = 'Crédito' then greatest(1, least(24, coalesce(p_parcelas, 1))) else 1 end;
  v_taxa := case when p_method = 'Crédito' then round(p_amount * coalesce(p_taxa_pct, 0) / 100 + coalesce(p_taxa_valor, 0), 2) else 0 end;
  v_liq := greatest(0, p_amount - v_taxa);

  select * into v_pay from payments where entry_id = p_entry and status <> 'cancelado' limit 1;
  if found then
    if v_pay.amount_paid > 0 then raise exception 'Este procedimento já tem recebimento no financeiro. Ajuste pelo Financeiro.'; end if;
    update payments set amount_due = p_amount, method = p_method, parcelas = v_parc,
      valor_parcela = round(p_amount / v_parc, 2),
      taxa_percentual = case when p_method = 'Crédito' then coalesce(p_taxa_pct, 0) else 0 end,
      taxa_valor = case when p_method = 'Crédito' then coalesce(p_taxa_valor, 0) else 0 end, valor_liquido = v_liq,
      amount_paid = case when v_pago then p_amount else 0 end,
      status = case when v_pago then 'pago' else 'pendente' end::pay_status,
      paid_at = case when v_pago then v_entry.performed_at else null end,
      due_date = case when v_pago then null else (v_entry.performed_at::date + 30) end
    where id = v_pay.id returning id into v_id;
  else
    insert into payments (patient_id, entry_id, amount_due, amount_paid, method, status, due_date, paid_at,
                          parcelas, valor_parcela, taxa_percentual, taxa_valor, valor_liquido)
    values (v_entry.patient_id, p_entry, p_amount, case when v_pago then p_amount else 0 end, p_method,
            case when v_pago then 'pago' else 'pendente' end::pay_status,
            case when v_pago then null else (v_entry.performed_at::date + 30) end,
            case when v_pago then v_entry.performed_at else null end,
            v_parc, round(p_amount / v_parc, 2),
            case when p_method = 'Crédito' then coalesce(p_taxa_pct, 0) else 0 end,
            case when p_method = 'Crédito' then coalesce(p_taxa_valor, 0) else 0 end, v_liq)
    returning id into v_id;
  end if;
  return v_id;
end $$;
