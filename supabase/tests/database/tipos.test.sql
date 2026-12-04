-- Testes de RLS de tipos_figurino e da atribuição de tipo às pessoas (T6).
-- Rodar com: npm run test:rls
begin;
select plan(18);

-- Arrange (como postgres, sem RLS) -------------------------------------------
-- g: gestor · d: Diretoria · b1: brincante com tipo · b2: brincante sem tipo
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local');

insert into public.pessoas (id, nome, email, papel) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor'),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria'),
  ('00000000-0000-4000-8000-0000000000b1', 'Brinc 1',   'b1@teste.local', 'brincante'),
  ('00000000-0000-4000-8000-0000000000b2', 'Brinc 2',   'b2@teste.local', 'brincante');

insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'Teste Dama',       null),
  ('00000000-0000-4000-8000-0000000000f2', 'Teste Cavalheiro', 15000);

update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f1'
  where id = '00000000-0000-4000-8000-0000000000b1';

create temp table esperado as select count(*)::int as total from public.tipos_figurino;
grant select on esperado to authenticated;

-- Leitura ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select results_eq(
  'select id from public.tipos_figurino',
  $$values ('00000000-0000-4000-8000-0000000000f1'::uuid)$$,
  'brincante lê só o tipo do próprio figurino'
);

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}';
select is_empty('select id from public.tipos_figurino', 'brincante sem figurino não lê nenhum tipo');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.tipos_figurino), (select total from esperado),
  'Diretoria lê todos os tipos');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.tipos_figurino), (select total from esperado),
  'gestor lê todos os tipos');

-- Quem não é gestor não grava ---------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok(
  $$insert into public.tipos_figurino (nome) values ('Noiva D')$$,
  '42501', null, 'Diretoria (consulta) não cria tipos');

update public.tipos_figurino set valor_fixado_centavos = 1 where id = '00000000-0000-4000-8000-0000000000f2';
update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f2'
  where id = '00000000-0000-4000-8000-0000000000b2';
reset role;
select is((select valor_fixado_centavos from public.tipos_figurino where id = '00000000-0000-4000-8000-0000000000f2'),
  15000, 'Diretoria (consulta) não muda o valor de um tipo');
select is((select tipo_figurino_id from public.pessoas where id = '00000000-0000-4000-8000-0000000000b2'),
  null, 'Diretoria (consulta) não atribui tipo');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$insert into public.tipos_figurino (nome) values ('Noiva B')$$,
  '42501', null, 'brincante não cria tipos');

update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f2'
  where id = '00000000-0000-4000-8000-0000000000b1';
reset role;
select is((select tipo_figurino_id from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'),
  '00000000-0000-4000-8000-0000000000f1'::uuid, 'brincante não troca o próprio tipo');

-- Gestor grava ------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$insert into public.tipos_figurino (nome, valor_fixado_centavos) values ('Teste Noiva', 20000)$$,
  'gestor cria tipo');

update public.tipos_figurino set nome = 'Teste Cavalheiro 2', valor_fixado_centavos = null
  where id = '00000000-0000-4000-8000-0000000000f2';
update public.pessoas set tipo_figurino_id = '00000000-0000-4000-8000-0000000000f2'
  where id = '00000000-0000-4000-8000-0000000000b2';
reset role;
select is((select valor_fixado_centavos from public.tipos_figurino where id = '00000000-0000-4000-8000-0000000000f2'),
  null, 'gestor edita o tipo e tira o valor fixado');
select is((select tipo_figurino_id from public.pessoas where id = '00000000-0000-4000-8000-0000000000b2'),
  '00000000-0000-4000-8000-0000000000f2'::uuid, 'gestor atribui tipo ao brincante');

-- Regras dos dados --------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$insert into public.tipos_figurino (nome) values ('  teste dama ')$$,
  '23505', null, 'nome repetido (ignorando maiúsculas e espaços) é recusado');

select throws_ok(
  $$insert into public.tipos_figurino (nome, valor_fixado_centavos) values ('Negativo', -1)$$,
  '23514', null, 'valor fixado negativo é recusado');

select throws_ok(
  $$insert into public.tipos_figurino (nome) values ('   ')$$,
  '23514', null, 'nome vazio é recusado');

select throws_ok(
  $$delete from public.tipos_figurino where id = '00000000-0000-4000-8000-0000000000f1'$$,
  '42501', null, 'nem o gestor apaga tipos');

reset role;
select throws_ok(
  $$delete from public.tipos_figurino where id = '00000000-0000-4000-8000-0000000000f1'$$,
  '23503', null, 'tipo em uso não pode ser apagado nem com service_role');

-- Sem login -------------------------------------------------------------------
set local role anon;
select throws_ok('select * from public.tipos_figurino', '42501', null, 'anônimo não lê tipos');

select * from finish();
rollback;
