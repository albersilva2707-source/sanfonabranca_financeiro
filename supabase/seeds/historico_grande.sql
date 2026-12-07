-- Seed grande do histórico (T16): 1.000 pagamentos de Maria e João, um a cada 3 horas
-- nos últimos ~125 dias, e o estorno de 1 em cada 50. Só para medir a rolagem e a
-- paginação no banco local; NÃO entra no db reset (supabase/config.jsonc).
-- Lançamento não se apaga: para voltar ao seed normal, rode npx supabase db reset.
--
-- Rodar (com o Supabase local no ar):
--   docker exec -i supabase_db_quadrilha-financeiro psql -U postgres < supabase/seeds/historico_grande.sql

begin;

insert into public.lancamentos (pessoa_id, tipo, valor_centavos, criado_por, criado_em)
select
  case when i % 2 = 0 then '10000000-0000-4000-8000-000000000004'::uuid  -- Maria
       else '10000000-0000-4000-8000-000000000005'::uuid end,            -- João
  'pagamento',
  1000 + (i % 40) * 100,
  '10000000-0000-4000-8000-000000000001',                                 -- Tesoureiro-chefe
  now() - make_interval(hours => 3 * i)
from generate_series(1, 1000) as i;

-- estorna 1 em cada 50 dos pagamentos acima (o estorno vem 1 hora depois do original)
insert into public.lancamentos (pessoa_id, tipo, valor_centavos, estorno_de, motivo, criado_por, criado_em)
select l.pessoa_id, 'estorno', l.valor_centavos, l.id, 'Seed grande: estorno de teste',
       '10000000-0000-4000-8000-000000000001', l.criado_em + interval '1 hour'
from (
  select l.*, row_number() over (order by l.criado_em) as n
    from public.lancamentos l
   where l.tipo = 'pagamento' and l.criado_por = '10000000-0000-4000-8000-000000000001'
     and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id)
) l
where l.n % 50 = 0;

commit;

select count(*) as lancamentos from public.lancamentos;
