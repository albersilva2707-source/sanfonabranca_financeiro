-- T16: histórico de lançamentos. Uma linha por lançamento, com a pessoa, quem lançou
-- e o vínculo com o estorno nos dois sentidos (o estorno aponta para o original; o
-- original mostra quando, por quem e por que foi estornado). Crédito de rifa traz a
-- rifa e quem vendeu.
--
-- security_invoker: a RLS de lancamentos vale para quem consulta (a Diretoria vê todos;
-- o brincante, só os seus, mesmo filtrando por outra pessoa). O nome de quem lançou sai
-- por nome_do_autor, que só revela nomes da Diretoria: o brincante não lê pessoas, mas
-- a SPEC pede que todo lançamento mostre qual gestor lançou.

create function public.nome_do_autor(p_pessoa uuid)
returns text
language sql stable security definer set search_path = ''
as $$
  select p.nome from public.pessoas p
   where p.id = p_pessoa and p.papel in ('gestor', 'diretoria');
$$;

revoke execute on function public.nome_do_autor(uuid) from public, anon;
grant execute on function public.nome_do_autor(uuid) to authenticated;

create view public.historico_lancamentos with (security_invoker = true) as
select
  l.id,
  l.pessoa_id,
  p.nome as pessoa_nome,
  l.tipo,
  l.valor_centavos,
  l.isencao_total,
  l.motivo,
  l.descricao,
  l.percentual_centesimos,
  l.criado_em,
  public.nome_do_autor(l.criado_por) as autor_nome,
  r.nome as rifa_nome,
  vendedor.nome as vendedor_nome,
  -- estorno → original
  l.estorno_de,
  o.tipo as original_tipo,
  o.isencao_total as original_isencao_total,
  o.valor_centavos as original_valor_centavos,
  o.criado_em as original_criado_em,
  -- original → estorno
  e.id as estorno_id,
  e.criado_em as estornado_em,
  public.nome_do_autor(e.criado_por) as estornado_por_nome,
  e.motivo as motivo_estorno
from public.lancamentos l
join public.pessoas p on p.id = l.pessoa_id
left join public.lancamentos o on o.id = l.estorno_de
left join public.lancamentos e on e.estorno_de = l.id
left join public.vendas_rifa v on v.id = l.venda_rifa_id and l.tipo = 'rifa'
left join public.rifas r on r.id = v.rifa_id
left join public.pessoas vendedor on vendedor.id = v.vendedor_id;

revoke all on public.historico_lancamentos from anon, authenticated;
grant select on public.historico_lancamentos to authenticated;

-- Diretoria pagina o histórico de todos do mais recente para o mais antigo.
create index lancamentos_criado_idx on public.lancamentos (criado_em desc, id);
