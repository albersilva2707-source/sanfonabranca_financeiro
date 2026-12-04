-- Testes do parcelamento (T11). Rodar com: npm run test:rls
begin;
select plan(29);

-- Arrange (como postgres): cenário isolado dentro da transação -----------------
update public.pessoas set tipo_figurino_id = null;
set local session_replication_role = replica;  -- o trigger impede apagar gastos; aqui é só limpeza do teste
delete from public.gastos;
set local session_replication_role = default;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'g@teste.local'),
  ('00000000-0000-4000-8000-0000000000d1', 'd@teste.local'),
  ('00000000-0000-4000-8000-0000000000b1', 'b1@teste.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'b2@teste.local'),
  ('00000000-0000-4000-8000-0000000000b3', 'b3@teste.local'),
  ('00000000-0000-4000-8000-0000000000b4', 'b4@teste.local');
insert into public.tipos_figurino (id, nome, valor_fixado_centavos) values
  ('00000000-0000-4000-8000-0000000000f1', 'T Dama', 17000);
insert into public.pessoas (id, nome, email, papel, ativo, tipo_figurino_id) values
  ('00000000-0000-4000-8000-0000000000a1', 'Gestor',    'g@teste.local',  'gestor',    true,  null),
  ('00000000-0000-4000-8000-0000000000d1', 'Diretoria', 'd@teste.local',  'diretoria', true,  null),
  ('00000000-0000-4000-8000-0000000000b1', 'Ana',       'b1@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b2', 'Bia',       'b2@teste.local', 'brincante', true,  '00000000-0000-4000-8000-0000000000f1'),
  ('00000000-0000-4000-8000-0000000000b3', 'Clara',     'b3@teste.local', 'brincante', true,  null),
  ('00000000-0000-4000-8000-0000000000b4', 'Duda',      'b4@teste.local', 'brincante', false, '00000000-0000-4000-8000-0000000000f1');

set local role authenticated;
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 3, '2026-01-31')$$,
  'QFE06', null, 'antes do fechamento não parcela');
select lives_ok($$select public.fechar_rateio()$$, 'gestor fecha o rateio');

-- Só o gestor parcela -------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 3, '2026-01-31')$$,
  '42501', null, 'Diretoria (consulta) não parcela');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 3, '2026-01-31')$$,
  '42501', null, 'brincante não parcela nem a si mesmo');

-- Gestor parcela -------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 3, '2026-01-31')$$,
  'gestor parcela R$ 170 em 3');
select results_eq(
  $$select numero::int, vencimento, valor_centavos from public.parcelas
     where pessoa_id = '00000000-0000-4000-8000-0000000000b1' order by numero$$,
  $$values (1, '2026-01-31'::date, 5666), (2, '2026-02-28'::date, 5666), (3, '2026-03-31'::date, 5668)$$,
  'mensais a partir do primeiro vencimento (dia 31 vira o último dia do mês); o centavo de ajuste fica na última'
);
select is((select sum(valor_centavos)::int from public.parcelas
            where pessoa_id = '00000000-0000-4000-8000-0000000000b1'), 17000, 'soma exatamente o débito');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b1', 2, '2026-02-10')$$,
  'QFE07', null, 'não parcela duas vezes');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b3', 2, '2026-02-10')$$,
  'QFE08', null, 'quem não tem figurino no rateio não é parcelado');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000ff', 2, '2026-02-10')$$,
  'QFE08', null, 'pessoa desconhecida');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 0, '2026-02-10')$$,
  '22023', null, 'quantidade zero');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 13, '2026-02-10')$$,
  '22023', null, 'mais de 12 parcelas');
select throws_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 2, null)$$,
  '22023', null, 'sem primeiro vencimento');
select lives_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b2', 1, '2026-02-10')$$,
  'parcela única');
select lives_ok($$select public.gerar_parcelas('00000000-0000-4000-8000-0000000000b4', 2, '2026-02-10')$$,
  'inativo também é parcelado (a dívida continua)');

-- Quem lê -------------------------------------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
select is((select count(*)::int from public.parcelas), 6, 'Diretoria (consulta) vê todas');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
select is((select count(*)::int from public.parcelas), 3, 'brincante vê só as próprias');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b4","role":"authenticated"}';
select is((select count(*)::int from public.parcelas), 2, 'inativo continua vendo as próprias');
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b3","role":"authenticated"}';
select is((select count(*)::int from public.parcelas), 0, 'quem não tem parcelas não vê as dos outros');

-- Vencimento: só o gestor muda, e só ele ---------------------------------------------
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000a1","role":"authenticated"}';
select lives_ok($$update public.parcelas set vencimento = '2026-03-05'
  where pessoa_id = '00000000-0000-4000-8000-0000000000b1' and numero = 2$$, 'gestor muda um vencimento');
select is((select vencimento from public.parcelas
            where pessoa_id = '00000000-0000-4000-8000-0000000000b1' and numero = 2), '2026-03-05'::date,
  'o vencimento novo fica gravado');
select throws_ok($$update public.parcelas set valor_centavos = 1$$, '42501', null, 'o valor não muda pela API');
select throws_ok($$insert into public.parcelas (pessoa_id, numero, vencimento, valor_centavos)
  values ('00000000-0000-4000-8000-0000000000b3', 1, '2026-02-10', 100)$$, '42501', null,
  'nem o gestor insere parcela direto');
select throws_ok($$delete from public.parcelas$$, '42501', null, 'nem o gestor apaga parcela');

set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000d1","role":"authenticated"}';
update public.parcelas set vencimento = '2027-01-01';
set local request.jwt.claims to '{"sub":"00000000-0000-4000-8000-0000000000b1","role":"authenticated"}';
update public.parcelas set vencimento = '2027-01-01';
reset role;
select is((select count(*)::int from public.parcelas where vencimento = '2027-01-01'), 0,
  'Diretoria (consulta) e brincante não mudam vencimento');

-- Nem com a chave service_role (postgres ignora RLS e grants) --------------------
select throws_ok($$update public.parcelas set valor_centavos = 1$$, 'QFE09', null, 'o valor da parcela não muda');
select throws_ok($$update public.parcelas set numero = numero + 10$$, 'QFE09', null, 'nem o número');
select throws_ok($$delete from public.parcelas$$, 'QFE09', null, 'parcela não é apagada');
select throws_ok($$update public.parcelas set vencimento = null$$, '23502', null, 'vencimento é obrigatório');

select * from finish();
rollback;
