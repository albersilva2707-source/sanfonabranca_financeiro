-- Testes do livro-caixa: pagamento, estorno e saldo (T12). Rodar com: npm run test:rls
begin;
select plan(38);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar gastos e lançamentos; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;  -- a integração (paridade) deixa lançamentos no banco local
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', 17000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true, null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true, null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true, null);

prepare saldo_ana as
  select debito_centavos, pago_centavos, abatimentos_centavos, restante_centavos, credito_a_favor_centavos, isento
    from public.saldo_brincante where pessoa_id = '00000000-0000-4000-8000-0000000000b1';

-- Só o gestor lança ------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 8000)$$,
  '42501', null, 'Diretoria (consulta) não lança');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 8000)$$,
  '42501', null, 'brincante não lança nem para si');

-- Pagamento com o rateio aberto (valor provisório) -----------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select results_eq('saldo_ana', $$values (17000::bigint, 0::bigint, 0::bigint, 17000::bigint, 0::bigint, false)$$,
  'sem lançamentos, deve o valor (provisório) do figurino');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 8000)$$,
  'gestor lança pagamento com o rateio aberto');
select results_eq('saldo_ana', $$values (17000::bigint, 8000::bigint, 0::bigint, 9000::bigint, 0::bigint, false)$$,
  'pagamento de R$ 80 atualiza pago e restante (critério 3)');
select is((select criado_por from public.lancamentos where pessoa_id = '00000000-0000-4000-8000-0000000000b1'),
  '00000000-0000-4000-8000-0000000000a1'::uuid, 'registra quem lançou');
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 0)$$,
  '22023', null, 'valor zero');
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', -100)$$,
  '22023', null, 'valor negativo');
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000ff', 100)$$,
  'QFE02', null, 'pessoa desconhecida');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b3', 1000)$$,
  'quem não tem figurino também pode pagar (fica a favor)');

-- Estorno (critério 6) ------------------------------------------------------------------
create temp table ids (nome text, id uuid);
grant all on ids to authenticated;
insert into ids select 'errado', public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 3000);
select results_eq('saldo_ana', $$values (17000::bigint, 11000::bigint, 0::bigint, 6000::bigint, 0::bigint, false)$$,
  'segundo pagamento (errado)');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.estornar_lancamento((select id from ids where nome = 'errado'), 'Valor errado')$$,
  '42501', null, 'Diretoria (consulta) não estorna');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.estornar_lancamento((select id from ids where nome = 'errado'), 'ab')$$,
  '22023', null, 'estorno exige motivo (3 a 200 caracteres)');
insert into ids select 'estorno', public.estornar_lancamento((select id from ids where nome = 'errado'), '  Valor errado  ');
select results_eq('saldo_ana', $$values (17000::bigint, 8000::bigint, 0::bigint, 9000::bigint, 0::bigint, false)$$,
  'estornar o pagamento devolve o saldo ao estado anterior (critério 6)');
select results_eq(
  $$select tipo::text, valor_centavos, estorno_de, motivo from public.lancamentos where id = (select id from ids where nome = 'estorno')$$,
  $$select 'estorno', 3000, (select id from ids where nome = 'errado'), 'Valor errado'$$,
  'o estorno aponta para o original, repete o valor e guarda o motivo sem espaços nas pontas');
select is((select count(*)::int from public.lancamentos where pessoa_id = '00000000-0000-4000-8000-0000000000b1'), 3,
  'o original e o estorno continuam no livro-caixa');
select throws_ok($$select public.estornar_lancamento((select id from ids where nome = 'errado'), 'De novo')$$,
  'QFE01', null, 'não estorna duas vezes');
select throws_ok($$select public.estornar_lancamento((select id from ids where nome = 'estorno'), 'Desfazer')$$,
  'QFE11', null, 'estorno não se estorna');
select throws_ok($$select public.estornar_lancamento('00000000-0000-4000-8000-0000000000ff', 'Qualquer')$$,
  'QFE02', null, 'lançamento desconhecido');

-- Pela API ninguém grava direto, nem o gestor -----------------------------------------
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values ('00000000-0000-4000-8000-0000000000b1', 'pagamento', 100, '00000000-0000-4000-8000-0000000000a1')$$,
  '42501', null, 'gestor não insere direto');
select throws_ok($$update public.lancamentos set valor_centavos = 1$$, '42501', null, 'nem altera');
select throws_ok($$delete from public.lancamentos$$, '42501', null, 'nem apaga');

-- Quem lê -------------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.lancamentos), 3, 'brincante vê só os próprios lançamentos');
select is((select count(*)::int from public.saldo_brincante), 1, 'e só o próprio saldo');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b2","role":"authenticated"}';
select is((select count(*)::int from public.lancamentos), 0, 'Bia não vê os lançamentos de Ana');
select is_empty($$select 1 from public.saldo_brincante where pessoa_id <> '00000000-0000-4000-8000-0000000000b2'$$,
  'nem o saldo de outra pessoa');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.lancamentos), 4, 'Diretoria (consulta) vê todos');
select results_eq(
  $$select nome, debito_centavos, credito_a_favor_centavos from public.saldo_brincante order by nome$$,
  $$values ('Ana'::text, 17000::bigint, 0::bigint), ('Bia', 17000::bigint, 0::bigint), ('Clara', 0::bigint, 1000::bigint)$$,
  'Diretoria vê o saldo de quem tem figurino ou lançamento; sem figurino, o pago fica a favor');

-- Rifa e ajuda braçal (gravados aqui como postgres; as RPCs são testadas em rifas e abatimentos) ----
reset role;
insert into public.rifas (id, nome, valor_bilhete_centavos) values
  ('00000000-0000-4000-8000-0000000000c1', 'Rifa do teste de lançamentos', 1000);
insert into public.vendas_rifa (id, rifa_id, vendedor_id, quantidade, valor_centavos, criado_por) values
  ('00000000-0000-4000-8000-0000000000c2', '00000000-0000-4000-8000-0000000000c1',
   '00000000-0000-4000-8000-0000000000b1', 2, 2000, '00000000-0000-4000-8000-0000000000a1');
insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por, venda_rifa_id, descricao) values
  ('00000000-0000-4000-8000-0000000000b1', 'rifa', 2000, '00000000-0000-4000-8000-0000000000a1', '00000000-0000-4000-8000-0000000000c2', null),
  ('00000000-0000-4000-8000-0000000000b1', 'ajuda_bracal', 1000, '00000000-0000-4000-8000-0000000000a1', null, 'Costura');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select results_eq('saldo_ana', $$values (17000::bigint, 8000::bigint, 3000::bigint, 6000::bigint, 0::bigint, false)$$,
  'rifa e ajuda braçal são abatimentos, não pagamento');

reset role;
with i as (
  insert into public.lancamentos (pessoa_id, tipo, valor_centavos, isencao_total, criado_por, motivo)
  values ('00000000-0000-4000-8000-0000000000b1', 'isencao', 0, true, '00000000-0000-4000-8000-0000000000a1', 'Família')
  returning id)
insert into ids select 'isencao', id from i;
set local role authenticated;
select results_eq('saldo_ana', $$values (17000::bigint, 8000::bigint, 9000::bigint, 0::bigint, 0::bigint, true)$$,
  'isenção total zera o restante (critério 5)');
select lives_ok($$select public.estornar_lancamento((select id from ids where nome = 'isencao'), 'Lançada errado')$$,
  'estorna a isenção total');
select results_eq('saldo_ana', $$values (17000::bigint, 8000::bigint, 3000::bigint, 6000::bigint, 0::bigint, false)$$,
  'sem a isenção, o restante volta');

-- Depois do fechamento, o débito é o congelado ------------------------------------------
select lives_ok($$select public.fechar_rateio()$$, 'fecha o rateio');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 10000)$$,
  'pagamento depois do fechamento');
select results_eq('saldo_ana', $$values (17000::bigint, 18000::bigint, 3000::bigint, 0::bigint, 4000::bigint, false)$$,
  'o que passa do débito vira crédito a favor; o restante não fica negativo');

-- Nem com a chave service_role (postgres ignora RLS e grants) ----------------------------
reset role;
select throws_ok($$update public.lancamentos set valor_centavos = 1$$, 'QFE10', null,
  'o banco recusa alterar lançamento');
select throws_ok($$delete from public.lancamentos$$, 'QFE10', null, 'e apagar');
select throws_ok($$insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por)
  values ('00000000-0000-4000-8000-0000000000b1', 'estorno', 0, '00000000-0000-4000-8000-0000000000a1')$$,
  '23514', null, 'estorno sem original e sem motivo é recusado');

select * from finish();
rollback;
