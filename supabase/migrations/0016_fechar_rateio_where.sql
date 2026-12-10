-- Correção: fechar_rateio falhava pela API com "UPDATE requires a WHERE clause".
-- O PostgREST do Supabase carrega a extensão safeupdate, que recusa UPDATE e DELETE
-- sem WHERE, mesmo dentro de funções. O teste SQL não pegava isso (roda sem a
-- extensão); agora tests/integracao/fechamento.test.ts fecha de verdade pela API.
-- Única mudança: "where id" no update do rateio (a tabela tem uma linha só, id = true).
-- create or replace mantém dono, security definer e permissões de EXECUTE.

create or replace function public.fechar_rateio()
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_fechado timestamptz;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem fechar o rateio' using errcode = '42501';
  end if;
  -- trava a linha: dois fechamentos ao mesmo tempo, o segundo espera e vê fechado
  select fechado_em into v_fechado from public.rateio for update;
  if v_fechado is not null then
    raise exception 'O rateio já foi fechado' using errcode = 'QFE04';
  end if;
  if not exists (select 1 from public.pessoas where tipo_figurino_id is not null) then
    raise exception 'Ninguém tem figurino: atribua os figurinos antes de fechar' using errcode = 'QFE05';
  end if;

  -- o valor cobrado de cada tipo (calculado ou fixado), o mesmo que a tela mostra
  update public.pessoas p
     set valor_figurino_centavos = c.cobrado_centavos::integer
    from public.custo_por_tipo c
   where c.tipo_id = p.tipo_figurino_id;

  update public.rateio set fechado_em = now(), fechado_por = (select auth.uid()) where id;
end;
$$;
