-- T9: relatório de gastos. Soma dos gastos válidos (não estornados) por categoria,
-- separando os GASTOS EXTRAS (lançados depois do fechamento). O total rateado e a
-- sobra de arredondamento vêm de resumo_rateio; a lista de extras, de gastos.
--
-- security_invoker: a RLS de gastos vale para quem consulta (brincante não vê
-- gasto nenhum). O filtro is_diretoria() repete a regra, como nas outras views.

create view public.gastos_por_categoria with (security_invoker = true) as
select
  g.categoria,
  g.extra,
  count(*)::bigint as quantidade,
  sum(g.valor_centavos)::bigint as total_centavos
from public.gastos g
where g.estornado_em is null
  and (select public.is_diretoria())
group by g.categoria, g.extra;

comment on view public.gastos_por_categoria is
  'Relatório de gastos: total por categoria dos gastos não estornados; extra = lançado depois do fechamento.';

revoke all on public.gastos_por_categoria from anon, authenticated;
grant select on public.gastos_por_categoria to authenticated;
