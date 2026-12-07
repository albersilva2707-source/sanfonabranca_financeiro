-- T15: o brincante vê o próprio débito com o rateio aberto (valor provisório).
-- Antes, saldo_brincante pegava o provisório de custo_por_tipo, que só a Diretoria lê:
-- para o brincante, o débito aparecia como 0.
--
-- 1. rateio_base (e com ela custo_por_tipo) passa a responder também a código do
--    servidor (funções security definer, que rodam como o dono e não como
--    anon/authenticated). Pela API continua só a Diretoria.
-- 2. debito_provisorio(tipo): o valor cobrado do tipo, só para a Diretoria ou para
--    quem é desse tipo. Não mostra materiais nem despesas gerais.
-- 3. saldo_brincante usa a função quando o custo_por_tipo não aparece (brincante).
--    Para a Diretoria nada muda: o coalesce para antes de chamar a função.

create or replace view public.rateio_base with (security_invoker = true) as
select
  coalesce((
    select sum(g.valor_centavos) from public.gastos g
    where not g.extra and (g.estornado_em is null or g.estorno_pos_fechamento)
      and not (g.categoria = 'material' and g.tipo_figurino_id is not null)
  ), 0)::bigint as despesas_gerais_centavos,
  (select count(*) from public.pessoas p where p.tipo_figurino_id is not null)::bigint as total_brincantes
where (select public.is_diretoria()) or current_user not in ('anon', 'authenticated');

create function public.debito_provisorio(p_tipo uuid)
returns bigint
language sql stable security definer set search_path = ''
as $$
  select c.cobrado_centavos
    from public.custo_por_tipo c
   where c.tipo_id = p_tipo
     and ((select public.is_diretoria())
          or p_tipo = (select p.tipo_figurino_id from public.pessoas p where p.id = (select auth.uid())));
$$;

revoke execute on function public.debito_provisorio(uuid) from public, anon;
grant execute on function public.debito_provisorio(uuid) to authenticated;

create or replace view public.saldo_brincante with (security_invoker = true) as
with validos as (
  select l.* from public.lancamentos l
   where l.tipo <> 'estorno'
     and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id)
),
por_pessoa as (
  select
    pessoa_id,
    coalesce(sum(valor_centavos) filter (where tipo = 'pagamento'), 0)::bigint as pago,
    coalesce(sum(valor_centavos) filter (where tipo <> 'pagamento' and not isencao_total), 0)::bigint as outros,
    bool_or(isencao_total) as isento
  from validos
  group by pessoa_id
),
base as (
  select
    p.id as pessoa_id,
    p.nome,
    p.ativo,
    p.tipo_figurino_id,
    coalesce(p.valor_figurino_centavos, c.cobrado_centavos, public.debito_provisorio(p.tipo_figurino_id), 0)::bigint
      as debito,
    coalesce(l.pago, 0) as pago,
    coalesce(l.outros, 0) as outros,
    coalesce(l.isento, false) as isento
  from public.pessoas p
  left join por_pessoa l on l.pessoa_id = p.id
  left join public.custo_por_tipo c on c.tipo_id = p.tipo_figurino_id
  where p.tipo_figurino_id is not null or p.valor_figurino_centavos is not null or l.pessoa_id is not null
),
creditos as (
  select *,
    case when isento then greatest(0, debito - pago - outros) else 0 end + outros as abatimentos
  from base
)
select
  pessoa_id,
  nome,
  ativo,
  tipo_figurino_id,
  debito as debito_centavos,
  pago as pago_centavos,
  abatimentos as abatimentos_centavos,
  pago + abatimentos as creditos_centavos,
  greatest(0, debito - pago - abatimentos) as restante_centavos,
  greatest(0, pago + abatimentos - debito) as credito_a_favor_centavos,
  isento
from creditos;
