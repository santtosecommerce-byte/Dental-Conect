-- Recria a busca para garantir que o resultado traga a coluna foto_path (a foto só aparece com autorização, no componente).
create or replace function search_patients(q text)
returns setof patients
language sql stable security invoker
set search_path = public, extensions
as $$
  select p.* from patients p
  where length(btrim(q)) >= 2
    and (
      unaccent(lower(p.full_name)) like '%' || unaccent(lower(btrim(q))) || '%'
      or (
        regexp_replace(q, '\D', '', 'g') <> ''
        and (
          regexp_replace(coalesce(p.cpf, ''), '\D', '', 'g') like '%' || regexp_replace(q, '\D', '', 'g') || '%'
          or regexp_replace(coalesce(p.whatsapp, ''), '\D', '', 'g') like '%' || regexp_replace(q, '\D', '', 'g') || '%'
          or regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') like '%' || regexp_replace(q, '\D', '', 'g') || '%'
        )
      )
    )
  order by p.full_name
  limit 10;
$$;
