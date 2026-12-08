-- Lista do campo Procedimento (Nova consulta): 11 procedimentos, cada um vinculado à sua categoria oficial,
-- que é salva no registro clínico. Só altera o conteúdo do catálogo, não o layout.

-- 0) Ajusta nomes criados em versões anteriores para a grafia final.
update procedures p set name = v.novo
from (values ('Manutenção ortodôntica','Manutenção orto.'), ('Implante unitário','Implante unt.'),
             ('Prótese PPR','Prótese ppr'), ('Prótese PT','Prótese pt')) as v(antigo, novo)
where p.name = v.antigo and not exists (select 1 from procedures q where q.name = v.novo);

-- 1) Renomeia os padrões criados com o nome da categoria em maiúsculas, se existirem.
with lista(nome, categoria) as (values
  ('Avaliação','AVALIAÇÃO'), ('Restauração','RESTAURAÇÃO'), ('Limpeza','LIMPEZA'),
  ('Manutenção orto.','MANUTENÇÃO ORTO.'), ('Canal','CANAL'), ('Clareamento','CLAREAMENTO'),
  ('Extração','EXTRAÇÃO'), ('Implante unt.','IMPLANTE UNT.'), ('Prótese ppr','PRÓTESE PPR'),
  ('Prótese pt','PRÓTESE PT'), ('Implante tipo protocolo','IMPLANTE TIPO PROTOCOLO'))
update procedures p set name = l.nome, categoria_proc = l.categoria
from lista l
where p.name = l.categoria and not exists (select 1 from procedures q where q.name = l.nome);

-- 2) Vincula à categoria oficial os procedimentos que já têm o nome da lista.
with lista(nome, categoria) as (values
  ('Avaliação','AVALIAÇÃO'), ('Restauração','RESTAURAÇÃO'), ('Limpeza','LIMPEZA'),
  ('Manutenção orto.','MANUTENÇÃO ORTO.'), ('Canal','CANAL'), ('Clareamento','CLAREAMENTO'),
  ('Extração','EXTRAÇÃO'), ('Implante unt.','IMPLANTE UNT.'), ('Prótese ppr','PRÓTESE PPR'),
  ('Prótese pt','PRÓTESE PT'), ('Implante tipo protocolo','IMPLANTE TIPO PROTOCOLO'))
update procedures p set categoria_proc = l.categoria
from lista l where p.name = l.nome;

-- 3) Inclui os que faltam.
with lista(nome, categoria) as (values
  ('Avaliação','AVALIAÇÃO'), ('Restauração','RESTAURAÇÃO'), ('Limpeza','LIMPEZA'),
  ('Manutenção orto.','MANUTENÇÃO ORTO.'), ('Canal','CANAL'), ('Clareamento','CLAREAMENTO'),
  ('Extração','EXTRAÇÃO'), ('Implante unt.','IMPLANTE UNT.'), ('Prótese ppr','PRÓTESE PPR'),
  ('Prótese pt','PRÓTESE PT'), ('Implante tipo protocolo','IMPLANTE TIPO PROTOCOLO'))
insert into procedures (name, categoria_proc, default_minutes, default_price, active)
select l.nome, l.categoria, 30, 0, true from lista l
where not exists (select 1 from procedures p where p.name = l.nome);

-- 4) Retira "Funcionamento" da lista, se foi criado em versão anterior (sem apagar registros existentes).
update procedures set active = false where name = 'Funcionamento';
