-- Remove duplicatas do campo Procedimento. Não apaga nada: linhas antigas são desativadas
-- (os atendimentos já registrados continuam com o nome original).

-- 1) Desativa nomes antigos e duplicados de versões anteriores (maiúsculas e grafias antigas).
update procedures set active = false
where name in ('AVALIAÇÃO','RESTAURAÇÃO','LIMPEZA','MANUTENÇÃO ORTO.','CANAL','CLAREAMENTO','EXTRAÇÃO',
               'IMPLANTE UNT.','PRÓTESE PPR','PRÓTESE PT','IMPLANTE TIPO PROTOCOLO',
               'Manutenção ortodôntica','Implante unitário','Prótese PPR','Prótese PT','Funcionamento');

-- 2) Garante uma única linha ativa por procedimento, com a categoria oficial.
do $$
declare r record; keep uuid;
begin
  for r in select * from (values
      ('Avaliação','AVALIAÇÃO'), ('Restauração','RESTAURAÇÃO'), ('Limpeza','LIMPEZA'),
      ('Manutenção orto.','MANUTENÇÃO ORTO.'), ('Canal','CANAL'), ('Clareamento','CLAREAMENTO'),
      ('Extração','EXTRAÇÃO'), ('Implante unt.','IMPLANTE UNT.'), ('Prótese ppr','PRÓTESE PPR'),
      ('Prótese pt','PRÓTESE PT'), ('Implante tipo protocolo','IMPLANTE TIPO PROTOCOLO')) as v(nome, cat)
  loop
    select id into keep from procedures where name = r.nome order by active desc, id limit 1;
    if keep is null then
      insert into procedures (name, categoria_proc, default_minutes, default_price, active)
      values (r.nome, r.cat, 30, 0, true);
    else
      update procedures set categoria_proc = r.cat, active = true where id = keep;
      update procedures set active = false where name = r.nome and id <> keep;
    end if;
  end loop;
end $$;
