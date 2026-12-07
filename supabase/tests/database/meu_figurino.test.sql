-- O brincante vê o próprio débito com o rateio aberto (valor provisório), igual ao que a
-- Diretoria vê, sem enxergar o custo dos outros tipos nem os gastos (T15).
-- Rodar com: npm run test:rls
begin;
select plan(14);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar gastos e lançamentos; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', null),
  ('00000000-0000-4000-8000-0000000000f2', 'T Noiva', 25000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor', 'g@teste.local',  'gestor',    true, null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',    'b1@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',    'b2@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',  'b3@teste.local', 'brincante', true, '00000000-0000-4000-8000-0000000000f2');
-- Dama: R$ 10 de material ÷ 2 + R$ 9 gerais ÷ 3 = R$ 8; Noiva fixada em R$ 250
insert into public.gastos (descricao, categoria, valor_centavos, tipo_figurino_id, criado_por) values
  ('Cetim',  'material',    1000, '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1'),
  ('Lanche', 'alimentacao',  900, null, '00000000-0000-4000-8000-0000000000a1');

prepare debito_ana as
  select debito_centavos, restante_centavos from public.saldo_brincante
   where pessoa_id = '00000000-0000-4000-8000-0000000000b1';

-- Rateio aberto: Diretoria e brincante veem o mesmo débito -------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select results_eq('debito_ana', $$values (800::bigint, 800::bigint)$$, 'Diretoria vê o débito provisório de Ana');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 300)$$, 'Ana paga R$ 3');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select results_eq('debito_ana', $$values (800::bigint, 500::bigint)$$,
  'Ana vê o próprio débito provisório e o restante, iguais aos da Diretoria');
select is((select count(*)::int from public.saldo_brincante), 1, 'Ana só vê a própria linha do saldo');
select is(public.debito_provisorio('00000000-0000-4000-8000-0000000000f1'), 800::bigint,
  'Ana consulta o valor provisório do próprio tipo');
select is(public.debito_provisorio('00000000-0000-4000-8000-0000000000f2'), null::bigint,
  'Ana não consulta o valor de outro tipo');
select is(public.debito_provisorio(null), null::bigint, 'sem tipo, sem valor');

-- O brincante continua sem ver custos e gastos ---------------------------------------------
select is((select count(*)::int from public.custo_por_tipo), 0, 'brincante não vê o custo por tipo');
select is((select count(*)::int from public.rateio_base), 0, 'brincante não vê as despesas gerais');

-- Diretoria continua vendo tudo -----------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select results_eq(
  $$select nome, cobrado_centavos from public.custo_por_tipo where nome like 'T %' order by nome$$,
  $$values ('T Dama'::text, 800::bigint), ('T Noiva'::text, 25000::bigint)$$,
  'a Diretoria vê o custo de cada tipo como antes');
select is(public.debito_provisorio('00000000-0000-4000-8000-0000000000f2'), 25000::bigint,
  'a Diretoria consulta o valor de qualquer tipo');

-- Anônimo não chama a função ------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$select public.debito_provisorio('00000000-0000-4000-8000-0000000000f1')$$, '42501', null,
  'anônimo não consulta valores');

-- Depois do fechamento, vale o valor congelado ----------------------------------------------
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.fechar_rateio()$$, 'gestor fecha o rateio');
insert into public.gastos (descricao, categoria, valor_centavos, tipo_figurino_id)
  values ('Renda extra', 'material', 5000, '00000000-0000-4000-8000-0000000000f1');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select results_eq('debito_ana', $$values (800::bigint, 500::bigint)$$,
  'fechado, Ana vê o valor congelado (o gasto extra não muda)');

select * from finish();
rollback;
