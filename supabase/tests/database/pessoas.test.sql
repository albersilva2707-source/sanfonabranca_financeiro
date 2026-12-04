-- Testes de RLS da tabela pessoas (T2). Rodar com: npm run test:rls
-- Cada bloco simula um usuário logado: role authenticated + sub do JWT.
begin;
select plan(19);

-- Arrange (como postgres, sem RLS) -------------------------------------------
-- g1, g2: gestores · d: Diretoria · b1, b2: brincantes
-- bi: brincante inativo · gi: gestor inativo · novo: usuário do Auth ainda sem pessoa
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g1@teste.local'),
  ('00000000-0000-4000-8000-0000000000a2', 'g2@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b9', 'bi@teste.local'),
  ('00000000-0000-4000-8000-0000000000a9', 'gi@teste.local'),
  ('00000000-0000-4000-8000-0000000000c1', 'novo@teste.local');

insert into public.pessoas (id, nome, email, papel, ativo) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor 1',  'g1@teste.local', 'gestor',    true),
  ('00000000-0000-4000-8000-0000000000a2', 'Gestor 2',  'g2@teste.local', 'gestor',    true),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true),
  ('00000000-0000-4000-8000-0000000000b1', 'Brinc 1',   'b1@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b2', 'Brinc 2',   'b2@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b9', 'Inativo',   'bi@teste.local', 'brincante', false),
  ('00000000-0000-4000-8000-0000000000a9', 'Gest inat', 'gi@teste.local', 'gestor',    false);

create temp table esperado as select count(*)::int as total from public.pessoas;
grant select on esperado to authenticated;

-- Leitura ---------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select results_eq(
  'select id from public.pessoas',
  $$values ('00000000-0000-4000-8000-0000000000b1'::uuid)$$,
  'brincante lê só a própria linha'
);

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b9","role":"authenticated"}';
select results_eq(
  'select id from public.pessoas',
  $$values ('00000000-0000-4000-8000-0000000000b9'::uuid)$$,
  'brincante inativo continua lendo a própria linha'
);

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.pessoas), (select total from esperado),
  'Diretoria lê todas as pessoas');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select is((select count(*)::int from public.pessoas), (select total from esperado),
  'gestor lê todas as pessoas');

-- Quem não é gestor não grava ---------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
update public.pessoas set papel = 'gestor' where id = '00000000-0000-4000-8000-0000000000b1';
reset role;
select is((select papel::text from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'), 'brincante',
  'brincante não consegue se promover a gestor');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
update public.pessoas set nome = 'Hackeado' where id = '00000000-0000-4000-8000-0000000000b1';
reset role;
select is((select nome from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'), 'Brinc 1',
  'Diretoria (consulta) não altera ninguém');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a9","role":"authenticated"}';
update public.pessoas set nome = 'Hackeado' where id = '00000000-0000-4000-8000-0000000000b1';
reset role;
select is((select nome from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'), 'Brinc 1',
  'gestor inativo perde o poder de alterar');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok(
  $$insert into public.pessoas (id, nome, email) values ('00000000-0000-4000-8000-0000000000c1', 'Novo', 'novo@teste.local')$$,
  '42501', null, 'Diretoria (consulta) não cadastra pessoas');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok(
  $$insert into public.pessoas (id, nome, email) values ('00000000-0000-4000-8000-0000000000c1', 'Novo', 'novo@teste.local')$$,
  '42501', null, 'brincante não cadastra pessoas');

-- Gestor grava ------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$insert into public.pessoas (id, nome, email) values ('00000000-0000-4000-8000-0000000000c1', 'Novo', 'novo@teste.local')$$,
  'gestor cadastra pessoa');

update public.pessoas set papel = 'diretoria' where id = '00000000-0000-4000-8000-0000000000b2';
reset role;
select is((select papel::text from public.pessoas where id = '00000000-0000-4000-8000-0000000000b2'), 'diretoria',
  'gestor muda o papel de outra pessoa');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$update public.pessoas set email = 'outro@teste.local' where id = '00000000-0000-4000-8000-0000000000b1'$$,
  '42501', null, 'e-mail não muda pela API (só junto com o Auth)');

select throws_ok(
  $$delete from public.pessoas where id = '00000000-0000-4000-8000-0000000000b1'$$,
  '42501', null, 'nem o gestor apaga pessoas');

-- Sem login -------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok('select * from public.pessoas', '42501', null, 'anônimo não lê pessoas');
select throws_ok('select public.is_gestor()', '42501', null, 'anônimo não chama as funções de papel');

-- Nunca ficar sem gestor ----------------------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok(
  $$update public.pessoas set papel = 'diretoria' where id = '00000000-0000-4000-8000-0000000000a2'$$,
  'gestor rebaixa outro gestor quando ainda sobra um');

-- deixa g1 como único gestor ativo (inclui os gestores do seed, se houver)
reset role;
update public.pessoas set papel = 'diretoria'
  where papel = 'gestor' and ativo and id <> '00000000-0000-4000-8000-0000000000a1';

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok(
  $$update public.pessoas set papel = 'brincante' where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'P0001', 'Não é possível ficar sem nenhum gestor ativo', 'último gestor não pode ser rebaixado');

select throws_ok(
  $$update public.pessoas set ativo = false where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'P0001', 'Não é possível ficar sem nenhum gestor ativo', 'último gestor não pode ser inativado');

reset role;
select throws_ok(
  $$delete from public.pessoas where id = '00000000-0000-4000-8000-0000000000a1'$$,
  'P0001', 'Não é possível ficar sem nenhum gestor ativo', 'último gestor não pode ser apagado nem com service_role');

select * from finish();
rollback;
