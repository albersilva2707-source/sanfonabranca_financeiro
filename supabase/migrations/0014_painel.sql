-- T17: painel da Diretoria.
-- painel_totais: soma a própria saldo_brincante, então bate com a soma dos saldos.
--   arrecadado = só pagamentos (dinheiro que entrou); rifa, ajuda braçal e isenções
--   ficam em abatimentos. O total gasto vem do relatório (o app reusa o cálculo).
-- inadimplentes(hoje): quem tem parcela atrasada (vencida e não quitada), com a regra
--   de src/domain/parcelas.ts: pagamentos quitam da mais antiga para a mais nova, os
--   abatimentos das últimas para as primeiras. Assim as parcelas em aberto são um
--   trecho do meio, e há atraso se e só se a primeira em aberto (a 1ª cujo acumulado
--   passa do pago) já venceu. "hoje" vem do app (a data no fuso do celular).
-- Os dois só respondem à Diretoria (o brincante vê o próprio saldo em Meu figurino).

create view public.painel_totais with (security_invoker = true) as
select
  count(*) filter (where tipo_figurino_id is not null)::bigint as brincantes,
  coalesce(sum(pago_centavos), 0)::bigint as arrecadado_centavos,
  coalesce(sum(abatimentos_centavos), 0)::bigint as abatimentos_centavos,
  coalesce(sum(restante_centavos), 0)::bigint as a_receber_centavos,
  coalesce(sum(credito_a_favor_centavos), 0)::bigint as credito_a_favor_centavos
from public.saldo_brincante
having (select public.is_diretoria());

revoke all on public.painel_totais from anon, authenticated;
grant select on public.painel_totais to authenticated;

create function public.inadimplentes(p_hoje date)
returns table (pessoa_id uuid, nome text, ativo boolean, restante_centavos bigint, atrasada_desde date)
language sql stable security invoker set search_path = ''
as $$
  with acumulado as (
    select p.pessoa_id, p.vencimento,
           sum(p.valor_centavos) over (partition by p.pessoa_id order by p.vencimento, p.numero) as ate_aqui
      from public.parcelas p
  )
  select s.pessoa_id, s.nome, s.ativo, s.restante_centavos, min(a.vencimento) as atrasada_desde
    from public.saldo_brincante s
    join acumulado a on a.pessoa_id = s.pessoa_id
   where (select public.is_diretoria())
     and s.restante_centavos > 0
     and a.ate_aqui > s.pago_centavos   -- ainda não quitada pelos pagamentos
     and a.vencimento < p_hoje
   group by s.pessoa_id, s.nome, s.ativo, s.restante_centavos
   order by min(a.vencimento), s.nome;
$$;

revoke execute on function public.inadimplentes(date) from public, anon;
grant execute on function public.inadimplentes(date) to authenticated;
