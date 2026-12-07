-- Histórico (T16): view historico_lancamentos com a pessoa, o autor e o vínculo com o
-- estorno nos dois sentidos. A RLS de lancamentos vale (brincante vê só os seus).
-- Rodar com: npm run test:rls
begin;
select plan(15);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar lançamentos; aqui é só limpeza do teste
delete from public.lancamentos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local');
insert into public.pessoas (id, nome, email, papel, ativo) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true);

create temp table ids (nome text, id uuid);
grant all on ids to authenticated;

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
insert into ids select 'certo',  public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 8000);
insert into ids select 'errado', public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 3000);
insert into ids select 'estorno', public.estornar_lancamento((select id from ids where nome = 'errado'), 'Valor errado');
insert into ids select 'bia',    public.lancar_pagamento('00000000-0000-4000-8000-0000000000b2', 5000);

-- Brincante: só os próprios, com autor -------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.historico_lancamentos), 3, 'Ana vê só os próprios 3 lançamentos');
select is((select count(*)::int from public.historico_lancamentos
            where pessoa_id = '00000000-0000-4000-8000-0000000000b2'), 0,
  'Ana não consegue filtrar para Bia (a RLS garante)');
select is((select count(distinct pessoa_nome)::int from public.historico_lancamentos where pessoa_nome = 'Ana'), 1,
  'o nome da própria pessoa aparece');
select is((select count(*)::int from public.historico_lancamentos where autor_nome = 'Gestor'), 3,
  'Ana vê quem lançou (o nome do gestor)');
select is(public.nome_do_autor('00000000-0000-4000-8000-0000000000b2'), null,
  'o nome de um brincante não sai pela função de autor');

-- Vínculo com o estorno ------------------------------------------------------------------
select results_eq(
  $$select estorno_id, motivo_estorno, estornado_por_nome from public.historico_lancamentos
     where id = (select id from ids where nome = 'errado')$$,
  $$select (select id from ids where nome = 'estorno'), 'Valor errado'::text, 'Gestor'::text$$,
  'o original aponta para o estorno, com motivo e quem estornou');
select ok((select estornado_em is not null from public.historico_lancamentos
            where id = (select id from ids where nome = 'errado')), 'o original tem a data do estorno');
select results_eq(
  $$select estorno_de, original_tipo::text, original_valor_centavos from public.historico_lancamentos
     where id = (select id from ids where nome = 'estorno')$$,
  $$select (select id from ids where nome = 'errado'), 'pagamento'::text, 3000$$,
  'o estorno aponta para o original, com tipo e valor');
select is((select original_criado_em from public.historico_lancamentos where id = (select id from ids where nome = 'estorno')),
  (select criado_em from public.lancamentos where id = (select id from ids where nome = 'errado')),
  'o estorno traz a data do original');
select is((select estorno_id from public.historico_lancamentos where id = (select id from ids where nome = 'certo')), null,
  'lançamento não estornado não tem vínculo');

-- Diretoria: todos -------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.historico_lancamentos), 4, 'Diretoria vê os lançamentos de todos');
select is((select pessoa_nome from public.historico_lancamentos where id = (select id from ids where nome = 'bia')), 'Bia',
  'Diretoria vê o nome de cada brincante');
select is(public.nome_do_autor('00000000-0000-4000-8000-0000000000a1'), 'Gestor', 'o nome de quem é da Diretoria sai');

-- Anônimo não vê nada; índice para paginar por data ------------------------------------------
reset role;
set local role anon;
select throws_ok($$select * from public.historico_lancamentos$$, '42501', null, 'anônimo não lê o histórico');
reset role;
select has_index('public', 'lancamentos', 'lancamentos_criado_idx', 'índice para paginar o histórico de todos por data');

select * from finish();
rollback;
