-- Categoria no catálogo de procedimentos. O campo Procedimento (agenda e registro) passa a agrupar por categoria.
alter table procedures add column if not exists categoria_proc text;
alter table procedures drop constraint if exists procedures_categoria_proc_check;
alter table procedures add constraint procedures_categoria_proc_check check (
  categoria_proc is null or categoria_proc in ('AVALIAÇÃO','RESTAURAÇÃO','LIMPEZA','MANUTENÇÃO ORTO.','CANAL','CLAREAMENTO','EXTRAÇÃO','IMPLANTE UNT.','PRÓTESE PPR','PRÓTESE PT','IMPLANTE TIPO PROTOCOLO'));

-- Procedimentos adicionados ao catálogo SEM categoria (aparecem no grupo "Sem categoria" do campo Procedimento).
insert into procedures (name, categoria_proc, default_minutes, default_price, active)
select n, null, 30, 0, true
from unnest(array['AVALIAÇÃO','RESTAURAÇÃO','LIMPEZA','MANUTENÇÃO ORTO.','CANAL','CLAREAMENTO','EXTRAÇÃO','IMPLANTE UNT.','PRÓTESE PPR','PRÓTESE PT','IMPLANTE TIPO PROTOCOLO']) as n
where not exists (select 1 from procedures p where p.name = n);
