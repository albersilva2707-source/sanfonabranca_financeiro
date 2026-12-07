-- Auditoria de RLS (T18): todas as tabelas, views e RPCs, papel por papel.
--   Catálogo: RLS ligada, nada para anon, views security_invoker, search_path fixo,
--             e as listas exatas do que authenticated executa e grava (objeto novo sem
--             revoke/grant explícito quebra este teste).
--   7c: a figurinista (gestor) faz tudo que o tesoureiro-chefe faz (monta o cenário).
--   7:  o brincante A não lê nada do brincante B, em nenhuma tabela ou view.
--   7b: a Diretoria (consulta) lê tudo e não grava nada, nem por chamada direta.
-- Rodar com: npm run test:rls
begin;
select plan(93);

-- Catálogo ------------------------------------------------------------------------------------
-- objetos do próprio app (fora os de extensões, como o pgTAP)
create temp view funcoes_app as
select p.oid, p.proname, p.prosecdef, p.proconfig
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e');

select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity$$,
  'toda tabela tem RLS ligada');
select is_empty(
  $$select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'v'
       and not coalesce(c.reloptions @> array['security_invoker=true'], false)$$,
  'toda view é security_invoker (a RLS vale para quem consulta)');
select is_empty(
  $$select c.relname, a.privilege_type
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) a(privilege_type)
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
       and (has_table_privilege('anon', c.oid, a.privilege_type)
            or (a.privilege_type in ('SELECT', 'INSERT', 'UPDATE')
                and has_any_column_privilege('anon', c.oid, a.privilege_type)))$$,
  'anon não tem nenhum privilégio em tabela ou view');
select is_empty(
  $$select proname from funcoes_app where has_function_privilege('anon', oid, 'execute')$$,
  'anon não executa nenhuma função');
select is_empty(
  $$select proname from funcoes_app
     where proconfig is null or not proconfig @> array['search_path=""']$$,
  'toda função fixa search_path vazio');
select set_eq(
  $$select proname::text from funcoes_app where has_function_privilege('authenticated', oid, 'execute')$$,
  $$values ('papel_atual'), ('is_gestor'), ('is_diretoria'), ('debito_provisorio'), ('nome_do_autor'),
           ('inadimplentes'), ('estornar_gasto'), ('fechar_rateio'), ('gerar_parcelas'),
           ('lancar_pagamento'), ('estornar_lancamento'), ('lancar_ajuda_bracal'), ('lancar_isencao'),
           ('lancar_venda_rifa'), ('trocar_beneficiarios'), ('estornar_venda_rifa')$$,
  'authenticated executa só as RPCs conhecidas (funções de trigger e internas, não)');
select is_empty(
  $$select c.relname, a.privilege_type
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join (values ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('REFERENCES'), ('TRIGGER')) a(privilege_type)
     where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
       and has_table_privilege('authenticated', c.oid, a.privilege_type)$$,
  'authenticated não grava em tabela inteira nem apaga nada (só colunas liberadas)');
select set_eq(
  $$select table_name::text, privilege_type::text, column_name::text
      from information_schema.column_privileges
     where table_schema = 'public' and grantee = 'authenticated' and privilege_type in ('INSERT', 'UPDATE')$$,
  $$values ('pessoas', 'INSERT', 'id'), ('pessoas', 'INSERT', 'nome'), ('pessoas', 'INSERT', 'email'),
           ('pessoas', 'INSERT', 'papel'), ('pessoas', 'INSERT', 'ativo'),
           ('pessoas', 'UPDATE', 'nome'), ('pessoas', 'UPDATE', 'papel'), ('pessoas', 'UPDATE', 'ativo'),
           ('pessoas', 'UPDATE', 'tipo_figurino_id'),
           ('tipos_figurino', 'INSERT', 'nome'), ('tipos_figurino', 'INSERT', 'valor_fixado_centavos'),
           ('tipos_figurino', 'UPDATE', 'nome'), ('tipos_figurino', 'UPDATE', 'valor_fixado_centavos'),
           ('gastos', 'INSERT', 'descricao'), ('gastos', 'INSERT', 'categoria'), ('gastos', 'INSERT', 'valor_centavos'),
           ('gastos', 'INSERT', 'data'), ('gastos', 'INSERT', 'tipo_figurino_id'), ('gastos', 'INSERT', 'quantidade'),
           ('gastos', 'INSERT', 'valor_unitario_centavos'),
           ('parcelas', 'UPDATE', 'vencimento'),
           ('rifas', 'INSERT', 'nome'), ('rifas', 'INSERT', 'valor_bilhete_centavos'),
           ('rifas', 'UPDATE', 'nome'), ('rifas', 'UPDATE', 'valor_bilhete_centavos')$$,
  'authenticated grava só as colunas liberadas (o resto passa pelas RPCs)');
select is_empty(
  $$select d.defaclobjtype from pg_default_acl d join pg_namespace n on n.oid = d.defaclnamespace
     where n.nspname = 'public' and pg_get_userbyid(d.defaclrole) = 'postgres'
       and exists (select 1 from aclexplode(d.defaclacl) a
                    where pg_get_userbyid(a.grantee) in ('anon', 'authenticated'))$$,
  'objeto novo criado pelas migrations nasce sem permissão para anon e authenticated');

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- os triggers impedem apagar; aqui é só limpeza do teste
delete from public.gastos;
delete from public.lancamentos;
delete from public.parcelas;
delete from public.vendas_rifa;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a2', 'f@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000d2', 'x@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'a@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b@teste.local'),
  ('00000000-0000-4000-8000-0000000000c1', 'novo@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', 17000),
  ('00000000-0000-4000-8000-0000000000f2', 'T Cavalheiro', 15000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a2', 'Figurinista', 'f@teste.local', 'gestor',    true,  null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria',   'd@teste.local', 'diretoria', true,  null),
  ('00000000-0000-4000-8000-0000000000d2', 'Ex-gestor',   'x@teste.local', 'gestor',    false, null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',         'a@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',         'b@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f2');

create temp table ids (nome text primary key, id uuid);
grant select, insert on ids to authenticated;

-- 7c: a figurinista faz tudo que um gestor faz ---------------------------------------------
set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a2","role":"authenticated"}';

select lives_ok($$insert into public.pessoas (id, nome, email, papel)
    values ('00000000-0000-4000-8000-0000000000c1', 'Novo', 'novo@teste.local', 'brincante')$$,
  'figurinista cadastra pessoa');
select lives_ok($$update public.pessoas set nome = 'Novo Nome', ativo = false
    where id = '00000000-0000-4000-8000-0000000000c1'$$,
  'figurinista edita e inativa pessoa');
select lives_ok($$with t as (insert into public.tipos_figurino (nome) values ('T Extra') returning id)
    insert into ids select 'tipo', id from t$$,
  'figurinista cria tipo de figurino');
select lives_ok($$update public.tipos_figurino set valor_fixado_centavos = 9000 where id = (select id from ids where nome = 'tipo')$$,
  'figurinista edita tipo de figurino');
select lives_ok($$insert into public.gastos (descricao, categoria, valor_centavos, data, tipo_figurino_id)
    values ('Tecido', 'material', 5000, '2026-05-01', '00000000-0000-4000-8000-0000000000f1')$$,
  'figurinista lança gasto');
select lives_ok($$with g as (insert into public.gastos (descricao, categoria, valor_centavos, data)
      values ('Gasolina errada', 'combustivel', 999, '2026-05-02') returning id)
    insert into ids select 'gasto', id from g$$,
  'figurinista lança outro gasto');
select lives_ok($$select public.estornar_gasto((select id from ids where nome = 'gasto'), 'Valor errado')$$,
  'figurinista estorna gasto');
select lives_ok($$with r as (insert into public.rifas (nome, valor_bilhete_centavos) values ('Rifa T18', 500) returning id)
    insert into ids select 'rifa', id from r$$,
  'figurinista cria rifa');
select lives_ok($$update public.rifas set nome = 'Rifa de São João T18' where id = (select id from ids where nome = 'rifa')$$,
  'figurinista edita rifa');
select lives_ok($$select public.fechar_rateio()$$, 'figurinista fecha o rateio');
select lives_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 2, '2026-06-10')$$,
  'figurinista parcela (Ana)');
select lives_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 2, '2026-06-10')$$,
  'figurinista parcela (Bia)');
select lives_ok($$update public.parcelas set vencimento = '2026-06-20'
    where pessoa_id = '00000000-0000-4000-8000-0000000000b2' and numero = 1$$,
  'figurinista muda vencimento');
select lives_ok($$insert into ids select 'pagamento', public.lancar_pagamento('00000000-0000-4000-8000-0000000000b2', 1000)$$,
  'figurinista lança pagamento');
select lives_ok($$select public.estornar_lancamento((select id from ids where nome = 'pagamento'), 'Lançado em dobro')$$,
  'figurinista estorna pagamento');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b2', 500)$$,
  'figurinista lança outro pagamento');
select lives_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b2', 'Costura', 700)$$,
  'figurinista lança ajuda braçal');
select lives_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b2', 'valor', 300, null, 'Desconto')$$,
  'figurinista lança isenção');
select lives_ok($$insert into ids select 'venda', public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b2', 4, null)$$,
  'figurinista lança venda de rifa (Bia vendeu 4)');
select lives_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'venda'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b2","valor":2000}]')$$,
  'figurinista troca beneficiários');
select lives_ok($$insert into ids select 'venda2', public.lancar_venda_rifa((select id from ids where nome = 'rifa'),
    '00000000-0000-4000-8000-0000000000b2', 1, null)$$,
  'figurinista lança outra venda');
select lives_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'venda2'), 'Venda errada')$$,
  'figurinista estorna venda de rifa');
select lives_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 1500)$$,
  'figurinista lança pagamento (Ana)');
select is((select count(*) from public.saldo_brincante where pessoa_id in ('00000000-0000-4000-8000-0000000000b1', '00000000-0000-4000-8000-0000000000b2'))::int, 2,
  'figurinista lê o saldo da Ana e da Bia');

-- o que existe no banco, para comparar com o que cada papel lê
reset role;
create temp table totais as
select 'pessoas' as rel, count(*) as n from public.pessoas
union all select 'tipos_figurino', count(*) from public.tipos_figurino
union all select 'gastos', count(*) from public.gastos
union all select 'rateio', count(*) from public.rateio
union all select 'parcelas', count(*) from public.parcelas
union all select 'lancamentos', count(*) from public.lancamentos
union all select 'rifas', count(*) from public.rifas
union all select 'vendas_rifa', count(*) from public.vendas_rifa
union all select 'rateio_base', count(*) from public.rateio_base
union all select 'custo_por_tipo', count(*) from public.custo_por_tipo
union all select 'resumo_rateio', count(*) from public.resumo_rateio
union all select 'gastos_por_categoria', count(*) from public.gastos_por_categoria
union all select 'saldo_brincante', count(*) from public.saldo_brincante
union all select 'historico_lancamentos', count(*) from public.historico_lancamentos
union all select 'rifas_resumo', count(*) from public.rifas_resumo
union all select 'vendas_rifa_resumo', count(*) from public.vendas_rifa_resumo
union all select 'painel_totais', count(*) from public.painel_totais;
grant select on totais to authenticated;
set local role authenticated;

-- 7: Ana (brincante) não lê nada da Bia ---------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';

select results_eq($$select id from public.pessoas$$,
  $$values ('00000000-0000-4000-8000-0000000000b1'::uuid)$$, 'pessoas: só a própria linha');
select results_eq($$select id from public.tipos_figurino$$,
  $$values ('00000000-0000-4000-8000-0000000000f1'::uuid)$$, 'tipos_figurino: só o próprio tipo');
select is_empty($$select 1 from public.gastos$$, 'gastos: nada');
select is_empty($$select 1 from public.parcelas where pessoa_id <> '00000000-0000-4000-8000-0000000000b1'$$,
  'parcelas: nada de outra pessoa');
select is((select count(*) from public.parcelas)::int, 2, 'parcelas: as próprias, sim');
select is_empty($$select 1 from public.lancamentos where pessoa_id <> '00000000-0000-4000-8000-0000000000b1'$$,
  'lancamentos: nada de outra pessoa');
select is_empty($$select 1 from public.vendas_rifa$$, 'vendas_rifa: nada das vendas da Bia');
select is_empty($$select 1 from public.rateio_base$$, 'rateio_base: nada');
select is_empty($$select 1 from public.custo_por_tipo where tipo_id <> '00000000-0000-4000-8000-0000000000f1'$$,
  'custo_por_tipo: nada de outro tipo');
select is_empty($$select 1 from public.resumo_rateio
    where coalesce(despesas_gerais_centavos, 0) <> 0 or coalesce(total_calculado_centavos, 0) <> 0$$,
  'resumo_rateio: nenhum valor de gasto');
select is_empty($$select 1 from public.gastos_por_categoria where coalesce(total_centavos, 0) <> 0$$,
  'gastos_por_categoria: nenhum valor de gasto');
select results_eq($$select pessoa_id from public.saldo_brincante$$,
  $$values ('00000000-0000-4000-8000-0000000000b1'::uuid)$$, 'saldo_brincante: só o próprio');
select is_empty($$select 1 from public.historico_lancamentos where pessoa_id <> '00000000-0000-4000-8000-0000000000b1'$$,
  'historico_lancamentos: nada de outra pessoa');
select is((select count(*) from public.historico_lancamentos)::int, 1, 'historico_lancamentos: o próprio, sim');
select is((select coalesce(sum(bilhetes), 0) from public.rifas_resumo)::int, 0,
  'rifas_resumo: não conta os bilhetes vendidos pela Bia');
select is_empty($$select 1 from public.vendas_rifa_resumo$$, 'vendas_rifa_resumo: nada');
select is_empty($$select 1 from public.painel_totais$$, 'painel_totais: nada');
select is_empty($$select 1 from public.inadimplentes('2027-01-01')$$, 'inadimplentes: nada');
select is(public.debito_provisorio('00000000-0000-4000-8000-0000000000f2'), null,
  'debito_provisorio: não revela o custo do tipo da Bia');
select is(public.nome_do_autor('00000000-0000-4000-8000-0000000000b2'), null,
  'nome_do_autor: não revela o nome de outro brincante');
select is_empty($$select 1 from public.rateio where fechado_em is null$$,
  'rateio: só a data de fechamento, sem dado pessoal');
-- e não grava
update public.pessoas set nome = 'Hackeada' where id = '00000000-0000-4000-8000-0000000000b2';
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 100000)$$,
  '42501', null, 'brincante não lança pagamento para si');

-- 7b: a Diretoria (consulta) lê tudo ---------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';

select set_eq(
  $$select 'pessoas' as rel, count(*) as n from public.pessoas
    union all select 'tipos_figurino', count(*) from public.tipos_figurino
    union all select 'gastos', count(*) from public.gastos
    union all select 'rateio', count(*) from public.rateio
    union all select 'parcelas', count(*) from public.parcelas
    union all select 'lancamentos', count(*) from public.lancamentos
    union all select 'rifas', count(*) from public.rifas
    union all select 'vendas_rifa', count(*) from public.vendas_rifa
    union all select 'rateio_base', count(*) from public.rateio_base
    union all select 'custo_por_tipo', count(*) from public.custo_por_tipo
    union all select 'resumo_rateio', count(*) from public.resumo_rateio
    union all select 'gastos_por_categoria', count(*) from public.gastos_por_categoria
    union all select 'saldo_brincante', count(*) from public.saldo_brincante
    union all select 'historico_lancamentos', count(*) from public.historico_lancamentos
    union all select 'rifas_resumo', count(*) from public.rifas_resumo
    union all select 'vendas_rifa_resumo', count(*) from public.vendas_rifa_resumo
    union all select 'painel_totais', count(*) from public.painel_totais$$,
  $$select rel, n from totais$$,
  'Diretoria lê todas as linhas de todas as tabelas e views');
select is((select count(*) from public.inadimplentes('2027-01-01'))::int, 2, 'Diretoria lê os inadimplentes');
select isnt(public.debito_provisorio('00000000-0000-4000-8000-0000000000f2'), null, 'Diretoria lê o débito de qualquer tipo');

-- 7b: ... e não grava nada, nem por chamada direta --------------------------------------------
select throws_ok($$insert into public.pessoas (id, nome, email, papel)
    values ('00000000-0000-4000-8000-0000000000c1', 'X', 'novo@teste.local', 'brincante')$$,
  '42501', null, 'Diretoria não cadastra pessoa');
select throws_ok($$insert into public.tipos_figurino (nome) values ('T Diretoria')$$,
  '42501', null, 'Diretoria não cria tipo');
select throws_ok($$insert into public.gastos (descricao, categoria, valor_centavos, data)
    values ('Bolo', 'alimentacao', 100, '2026-05-01')$$,
  '42501', null, 'Diretoria não lança gasto');
select throws_ok($$insert into public.rifas (nome, valor_bilhete_centavos) values ('Rifa D', 100)$$,
  '42501', null, 'Diretoria não cria rifa');
select throws_ok($$insert into public.rateio default values$$, '42501', null, 'Diretoria não grava rateio');
select throws_ok($$insert into public.parcelas (pessoa_id) values ('00000000-0000-4000-8000-0000000000b1')$$,
  '42501', null, 'Diretoria não cria parcela');
select throws_ok($$insert into public.lancamentos (pessoa_id) values ('00000000-0000-4000-8000-0000000000b1')$$,
  '42501', null, 'Diretoria não grava lançamento direto');
select throws_ok($$insert into public.vendas_rifa (rifa_id) values ((select id from ids where nome = 'rifa'))$$,
  '42501', null, 'Diretoria não grava venda direto');

update public.pessoas set nome = 'Mudada', ativo = false where id = '00000000-0000-4000-8000-0000000000b2';
update public.tipos_figurino set nome = 'Mudado' where id = '00000000-0000-4000-8000-0000000000f2';
update public.rifas set nome = 'Mudada' where id = (select id from ids where nome = 'rifa');
update public.parcelas set vencimento = '2030-01-01' where pessoa_id = '00000000-0000-4000-8000-0000000000b2';
select results_eq($$select nome, ativo from public.pessoas where id = '00000000-0000-4000-8000-0000000000b2'$$,
  $$values ('Bia'::text, true)$$, 'Diretoria não edita nem inativa pessoa (nem a Ana editou)');
select is((select nome from public.tipos_figurino where id = '00000000-0000-4000-8000-0000000000f2'), 'T Cavalheiro',
  'Diretoria não edita tipo');
select is((select nome from public.rifas where id = (select id from ids where nome = 'rifa')), 'Rifa de São João T18',
  'Diretoria não edita rifa');
select is((select count(*) from public.parcelas where vencimento = '2030-01-01')::int, 0,
  'Diretoria não muda vencimento');

select throws_ok($$delete from public.pessoas$$, '42501', null, 'Diretoria não apaga pessoas');
select throws_ok($$delete from public.tipos_figurino$$, '42501', null, 'Diretoria não apaga tipos');
select throws_ok($$delete from public.gastos$$, '42501', null, 'Diretoria não apaga gastos');
select throws_ok($$delete from public.rateio$$, '42501', null, 'Diretoria não apaga o rateio');
select throws_ok($$delete from public.parcelas$$, '42501', null, 'Diretoria não apaga parcelas');
select throws_ok($$delete from public.lancamentos$$, '42501', null, 'Diretoria não apaga lançamentos');
select throws_ok($$delete from public.rifas$$, '42501', null, 'Diretoria não apaga rifas');
select throws_ok($$delete from public.vendas_rifa$$, '42501', null, 'Diretoria não apaga vendas');
select throws_ok($$update public.lancamentos set valor_centavos = 1$$, '42501', null, 'Diretoria não altera lançamento');

select throws_ok($$select public.estornar_gasto((select id from public.gastos limit 1), 'Tentativa')$$,
  '42501', null, 'Diretoria não estorna gasto');
select throws_ok($$select public.fechar_rateio()$$, '42501', null, 'Diretoria não fecha rateio');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 2, '2026-06-10')$$,
  '42501', null, 'Diretoria não parcela');
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 100)$$,
  '42501', null, 'Diretoria não lança pagamento');
select throws_ok($$select public.estornar_lancamento((select id from public.lancamentos limit 1), 'Tentativa')$$,
  '42501', null, 'Diretoria não estorna lançamento');
select throws_ok($$select public.lancar_ajuda_bracal('00000000-0000-4000-8000-0000000000b1', 'Costura', 100)$$,
  '42501', null, 'Diretoria não lança ajuda braçal');
select throws_ok($$select public.lancar_isencao('00000000-0000-4000-8000-0000000000b1', 'total', null, null, 'Tentativa')$$,
  '42501', null, 'Diretoria não lança isenção');
select throws_ok($$select public.lancar_venda_rifa((select id from ids where nome = 'rifa'), '00000000-0000-4000-8000-0000000000b1', 1, null)$$,
  '42501', null, 'Diretoria não lança venda');
select throws_ok($$select public.trocar_beneficiarios((select id from ids where nome = 'venda'),
    '[{"pessoa":"00000000-0000-4000-8000-0000000000b1","valor":2000}]')$$,
  '42501', null, 'Diretoria não troca beneficiários');
select throws_ok($$select public.estornar_venda_rifa((select id from ids where nome = 'venda'), 'Tentativa')$$,
  '42501', null, 'Diretoria não estorna venda');

-- Gestor inativo perde os poderes (continua vendo o próprio cadastro) -------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d2","role":"authenticated"}';
select throws_ok($$select public.lancar_pagamento('00000000-0000-4000-8000-0000000000b1', 100)$$,
  '42501', null, 'gestor inativo não lança');
select results_eq($$select id from public.pessoas$$,
  $$values ('00000000-0000-4000-8000-0000000000d2'::uuid)$$, 'gestor inativo lê só o próprio cadastro');

-- Sem login (anon) --------------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$select 1 from public.saldo_brincante$$, '42501', null, 'sem login não lê saldo');
select throws_ok($$select public.is_gestor()$$, '42501', null, 'sem login não chama RPC');

select * from finish();
rollback;
