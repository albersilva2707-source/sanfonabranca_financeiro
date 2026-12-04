-- Depois do fechamento, Figurinos e relatório mostram o rateio congelado (T9).
-- Rodar com: npm run test:rls
begin;
select plan(17);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar gastos; aqui é só limpeza do teste
delete from public.gastos;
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
insert into public.gastos (id, descricao, categoria, valor_centavos, tipo_figurino_id, criado_por) values
  ('00000000-0000-4000-8000-00000000e001', 'Cetim',  'material',    1000, '00000000-0000-4000-8000-0000000000f1',
   '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-00000000e002', 'Lanche', 'alimentacao',  900, null, '00000000-0000-4000-8000-0000000000a1'),
  ('00000000-0000-4000-8000-00000000e003', 'Fita',   'outras',       100, null, '00000000-0000-4000-8000-0000000000a1');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e003', 'Lançado errado')$$,
  'estorno antes do fechamento');
select is((select estorno_pos_fechamento from public.gastos where descricao = 'Fita'), false,
  'estorno antes do fechamento não é marcado como pós-fechamento');
select lives_ok($$select public.fechar_rateio()$$, 'gestor fecha o rateio');

reset role;  -- as claims continuam: as views enxergam como o gestor
create temp table custos_no_fechamento as select * from public.custo_por_tipo;
create temp table resumo_no_fechamento as select * from public.resumo_rateio;
grant select on custos_no_fechamento, resumo_no_fechamento to authenticated;
set local role authenticated;

-- Depois do fechamento -----------------------------------------------------------
select lives_ok($$insert into public.gastos (descricao, categoria, valor_centavos) values ('Refri', 'alimentacao', 10000)$$,
  'gasto extra');
select lives_ok($$select public.estornar_gasto('00000000-0000-4000-8000-00000000e001', 'Comprado em dobro')$$,
  'estorno de gasto do rateio depois do fechamento');
select is((select estorno_pos_fechamento from public.gastos where descricao = 'Cetim'), true,
  'o estorno fica marcado como feito depois do fechamento');
select lives_ok($$select public.estornar_gasto((select id from public.gastos where descricao = 'Refri'), 'Errado')$$,
  'estorno de gasto extra');

select set_eq($$select * from public.custo_por_tipo$$, $$select * from custos_no_fechamento$$,
  'Figurinos: o custo de cada tipo continua o do fechamento');
select set_eq($$select * from public.resumo_rateio$$, $$select * from resumo_no_fechamento$$,
  'resumo (sobra, rateado, não rateado) continua o do fechamento');
select is_empty($$select 1 from public.pessoas p join public.custo_por_tipo c on c.tipo_id = p.tipo_figurino_id
                  where p.valor_figurino_centavos is distinct from c.cobrado_centavos$$,
  'o cobrado de cada tipo é o débito congelado de quem usa o tipo');

select set_eq(
  $$select categoria::text, extra, estorno_pos_fechamento, quantidade::int, total_centavos::bigint
      from public.gastos_por_categoria$$,
  $$values ('material', false, true, 1, 1000::bigint), ('alimentacao', false, false, 1, 900::bigint)$$,
  'relatório: o gasto estornado depois do fechamento continua no rateado, marcado; extra estornado e estorno anterior ficam fora'
);

-- O valor fixado não muda depois do fechamento -------------------------------------
select throws_ok($$update public.tipos_figurino set valor_fixado_centavos = 30000
  where id = '00000000-0000-4000-8000-0000000000f2'$$, 'QFE04', null, 'gestor não muda o valor fixado');
select lives_ok($$update public.tipos_figurino set nome = 'T Noiva Real'
  where id = '00000000-0000-4000-8000-0000000000f2'$$, 'renomear o tipo continua possível');
select lives_ok($$insert into public.tipos_figurino (nome, valor_fixado_centavos) values ('T Novo', 1000)$$,
  'criar tipo novo continua possível (ninguém pode recebê-lo)');
select throws_ok($$update public.gastos set estorno_pos_fechamento = false$$, '42501', null,
  'a marca do estorno não é gravada pela API');

reset role;
select throws_ok($$update public.tipos_figurino set valor_fixado_centavos = null
  where id = '00000000-0000-4000-8000-0000000000f2'$$, 'QFE04', null, 'nem com service_role');
select throws_ok($$update public.gastos set estorno_pos_fechamento = false
  where descricao = 'Cetim'$$, 'QFE03', null, 'gasto estornado não muda, nem a marca');

select * from finish();
rollback;
