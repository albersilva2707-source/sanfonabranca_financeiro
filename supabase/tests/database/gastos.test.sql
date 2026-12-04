-- Testes de gastos (RLS e regras) e das views custo_por_tipo / resumo_rateio (T7).
-- Os valores esperados são os mesmos de tests/domain/rateio.test.ts.
-- Rodar com: npm run test:rls
begin;
select plan(28);

-- Arrange (como postgres, sem RLS): cenário isolado dentro da transação -------
-- Ninguém do seed entra no rateio e não há gastos anteriores.
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar gastos; aqui é só limpeza do teste
delete from public.gastos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local');
insert into public.pessoas (id, nome, email, papel) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local', 'gestor'),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local', 'diretoria');

insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama',       null),
  ('00000000-0000-4000-8000-0000000000f2', 'T Cavalheiro', null),
  ('00000000-0000-4000-8000-0000000000f3', 'T Noiva',      5000);

-- 10 damas e 30 cavalheiros (o primeiro brincante, b001, é dama)
insert into auth.users (id, email)
select ('00000000-0000-4000-8000-000000001' || lpad(i::text, 3, '0'))::uuid, 'b' || i || '@teste.local'
from generate_series(1, 40) i;
insert into public.pessoas (id, nome, email, papel, tipo_figurino_id)
select ('00000000-0000-4000-8000-000000001' || lpad(i::text, 3, '0'))::uuid, 'Brinc ' || i, 'b' || i || '@teste.local',
       'brincante',
       case when i <= 10 then '00000000-0000-4000-8000-0000000000f1'::uuid
            else '00000000-0000-4000-8000-0000000000f2'::uuid end
from generate_series(1, 40) i;

-- Gestor lança os gastos do exemplo da spec ------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';

select lives_ok($$
  insert into public.gastos (descricao, categoria, valor_centavos, data, tipo_figurino_id, quantidade, valor_unitario_centavos)
  values ('Cetim', 'material', 150000, '2026-05-02', '00000000-0000-4000-8000-0000000000f1', 50, 3000)
$$, 'gestor lança material de um tipo, com quantidade e valor unitário');

select lives_ok($$
  insert into public.gastos (descricao, categoria, valor_centavos, data) values
    ('Gasolina', 'combustivel', 30000, '2026-05-03'),
    ('Lanche',   'alimentacao', 30000, '2026-05-03'),
    ('Linhas',   'outras',      20000, '2026-05-04')
$$, 'gestor lança despesas gerais');

reset role;
select is((select count(distinct criado_por)::int from public.gastos), 1, 'criado_por é preenchido');
select is((select criado_por from public.gastos limit 1), '00000000-0000-4000-8000-0000000000a1'::uuid,
  'criado_por é quem lançou');

-- Views: exemplo da spec (critério 2) --------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';

select results_eq($$
  select quantidade, materiais_centavos, parte_material_centavos, parte_geral_centavos, calculado_centavos, cobrado_centavos
  from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'
$$, $$values (10::bigint, 150000::bigint, 15000::bigint, 2000::bigint, 17000::bigint, 17000::bigint)$$,
  'cada dama paga R$ 150 + R$ 20 = R$ 170');

select is((select calculado_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f2'),
  2000::bigint, 'cavalheiro sem material paga só a parte geral');

select results_eq($$
  select total_brincantes, despesas_gerais_centavos, total_rateado_centavos, total_calculado_centavos,
         sobra_arredondamento_centavos, nao_rateado_centavos
  from public.resumo_rateio
$$, $$values (40::bigint, 80000::bigint, 230000::bigint, 230000::bigint, 0::bigint, 0::bigint)$$,
  'totais do exemplo: tudo rateado, sem sobra');

-- Tipo sem brincantes, valor fixado e o que é despesa geral ----------------------
reset role;
insert into public.gastos (descricao, categoria, valor_centavos, data, tipo_figurino_id, criado_por) values
  ('Véu',     'material',   5000, '2026-05-05', '00000000-0000-4000-8000-0000000000f3', '00000000-0000-4000-8000-0000000000a1'),
  ('Van',     'transporte',  100, '2026-05-05', '00000000-0000-4000-8000-0000000000f1', '00000000-0000-4000-8000-0000000000a1');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';

select results_eq($$
  select quantidade, materiais_centavos, calculado_centavos, cobrado_centavos, diferenca_centavos
  from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f3'
$$, $$values (0::bigint, 5000::bigint, 0::bigint, 5000::bigint, 5000::bigint)$$,
  'material de tipo sem brincantes não é rateado; valor fixado aparece como cobrado');

select is((select materiais_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'),
  150000::bigint, 'transporte ligado a um tipo não é material do tipo');

-- geral: 80100 / 40 = 2002,5 → 2003 (arredonda para cima); sobra 40 × 2003 − 80100 = 20
select results_eq($$
  select despesas_gerais_centavos, parte_geral_centavos, sobra_arredondamento_centavos, nao_rateado_centavos,
         total_rateado_centavos
  from public.resumo_rateio
$$, $$values (80100::bigint, 2003::bigint, 20::bigint, 5000::bigint, 230100::bigint)$$,
  'arredonda a parte geral para cima e separa sobra e não rateado');

select is((select calculado_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'),
  17003::bigint, 'dama: 15000 + 2003');

select is((select total_cobrado_centavos from public.resumo_rateio), (10 * 17003 + 30 * 2003)::bigint,
  'total cobrado soma o valor de cada brincante');

-- Gasto extra não entra no rateio (o fechamento da T8 é que marca) ------------
reset role;
insert into public.gastos (descricao, categoria, valor_centavos, data, tipo_figurino_id, extra, criado_por) values
  ('Depois do fechamento', 'outras',   99900, '2026-06-01', null, true, '00000000-0000-4000-8000-0000000000a1'),
  ('Cetim extra',          'material', 77700, '2026-06-01', '00000000-0000-4000-8000-0000000000f1', true, '00000000-0000-4000-8000-0000000000a1');
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select despesas_gerais_centavos from public.resumo_rateio), 80100::bigint, 'gasto extra fica fora do rateio');
select is((select materiais_centavos from public.custo_por_tipo where tipo_id = '00000000-0000-4000-8000-0000000000f1'),
  150000::bigint, 'material extra de um tipo não muda o custo do tipo');

-- Brincante que sai do grupo continua contando (o figurino dele foi feito)
reset role;
update public.pessoas set ativo = false where id = '00000000-0000-4000-8000-000000001040';
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select total_brincantes from public.resumo_rateio), 40::bigint, 'brincante inativo continua no rateio');

-- Quem vê e quem grava -----------------------------------------------------------
select is((select count(*)::int from public.gastos), 8, 'Diretoria lê todos os gastos');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos) values ('x', 'outras', 1)$$,
  '42501', null, 'Diretoria (consulta) não lança gastos');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-000000001001","role":"authenticated"}';
select is_empty('select id from public.gastos', 'brincante não lê gastos');
select is_empty('select tipo_id from public.custo_por_tipo', 'brincante não lê o custo por tipo');
select is_empty('select total_brincantes from public.resumo_rateio', 'brincante não lê o resumo do rateio');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos) values ('x', 'outras', 1)$$,
  '42501', null, 'brincante não lança gastos');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos, extra) values ('x', 'outras', 1, true)$$,
  '42501', null, 'nem o gestor marca um gasto como extra (só o fechamento)');
select throws_ok($$update public.gastos set valor_centavos = 1$$, '42501', null, 'gasto lançado não é alterado');
select throws_ok($$delete from public.gastos$$, '42501', null, 'gasto lançado não é apagado');

-- Regras dos dados ---------------------------------------------------------------
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos) values ('x', 'outras', 0)$$,
  '23514', null, 'valor tem que ser maior que zero');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos, quantidade, valor_unitario_centavos)
  values ('x', 'material', 1000, 3, 300)$$,
  '23514', null, 'valor total tem que ser quantidade × valor unitário');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos, quantidade) values ('x', 'material', 1000, 3)$$,
  '23514', null, 'quantidade sem valor unitário é recusada');

reset role;
set local role anon;
select throws_ok('select * from public.gastos', '42501', null, 'anônimo não lê gastos');

select * from finish();
rollback;
