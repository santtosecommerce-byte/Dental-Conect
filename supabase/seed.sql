-- Dados iniciais do consultório. Rode após as migrações.
-- Preços ficam em 0: preencha em Procedimentos. Nenhum paciente fictício é criado.

-- Dentista responsável (dados da placa e do CRO informados pela clínica).
insert into professionals (name, cro, specialty, color)
select 'Dra. Ananda Faria', '110841', 'Odontologia', '#164a5e'
where not exists (select 1 from professionals where cro = '110841');

-- Catálogo de procedimentos com duração padrão (editável).
insert into procedures (name, default_minutes, default_price)
select v.name, v.minutes, 0 from (values
  ('Avaliação', 30), ('Limpeza', 60), ('Clareamento', 90), ('Manutenção ortodôntica', 30),
  ('Restauração', 60), ('Extração', 60), ('Canal', 90), ('Implante', 120)
) as v(name, minutes)
where not exists (select 1 from procedures p where p.name = v.name);

-- Automações: criadas desligadas. Só ative depois de aprovar os templates na Meta.
insert into automations (kind, template, offset_days, active)
select v.kind, v.template, v.dias, false from (values
  ('lembrete_24h',     'Olá {{nome}}, lembrete: sua consulta é amanhã, {{data}} às {{horario}}.', -1),
  ('confirmacao',      'Olá {{nome}}, sua consulta de {{procedimento}} está marcada para {{data}} às {{horario}}.', 0),
  ('limpeza_6m',       'Olá {{nome}}, já faz 6 meses desde sua última limpeza. Quer agendar?', 182),
  ('manutencao_orto',  'Olá {{nome}}, é hora da sua manutenção ortodôntica. Podemos marcar?', 30),
  ('paciente_ausente', 'Olá {{nome}}, sentimos sua falta. Quer remarcar sua consulta?', 1),
  ('reativacao',       'Olá {{nome}}, faz um tempo que não nos vemos. Podemos cuidar do seu sorriso?', 180),
  ('aniversario',      'Feliz aniversário, {{nome}}! Desejamos um dia muito especial.', 0)
) as v(kind, template, dias)
where not exists (select 1 from automations a where a.kind = v.kind);

-- Configurações gerais da clínica.
insert into settings (key, value) values
  ('clinica', '{"nome":"Dra. Ananda Faria Odontologia","endereco":"R. Maria Isabel Rezende, 293, Vila Izabel, Guarulhos-SP, CEP 07241-450","telefone":"(11) 99424-0021"}'::jsonb),
  ('whatsapp', '{"modo":"teste","observacao":"Trocar para producao somente com credenciais oficiais da Meta"}'::jsonb)
on conflict (key) do nothing;
