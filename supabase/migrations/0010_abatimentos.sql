-- T13: ajuda braçal e isenção. Os dois são abatimentos no saldo (view saldo_brincante,
-- da 0009) e quitam a partir das parcelas finais (src/domain/parcelas.ts).

alter table public.lancamentos
  add column descricao text check (descricao is null or length(descricao) between 3 and 200),
  -- isenção em %: o valor é convertido em R$ no lançamento; o % fica para o histórico
  add column percentual_centesimos integer check (percentual_centesimos between 1 and 10000),
  add constraint lancamentos_ajuda_descricao check (tipo <> 'ajuda_bracal' or descricao is not null),
  add constraint lancamentos_isencao_motivo check (tipo <> 'isencao' or motivo is not null),
  add constraint lancamentos_percentual check (percentual_centesimos is null or tipo = 'isencao');

-- Ajuda braçal: descrição do trabalho e valor em R$ (sem cálculo por hora). A qualquer hora.
create function public.lancar_ajuda_bracal(p_pessoa uuid, p_descricao text, p_valor integer)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_descricao text := trim(coalesce(p_descricao, ''));
  v_id uuid;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem lançar ajuda braçal' using errcode = '42501';
  end if;
  if length(v_descricao) not between 3 and 200 then
    raise exception 'Descreva o trabalho (3 a 200 caracteres)' using errcode = '22023';
  end if;
  if p_valor is null or p_valor <= 0 then
    raise exception 'O valor tem que ser maior que zero' using errcode = '22023';
  end if;
  if not exists (select 1 from public.pessoas where id = p_pessoa) then
    raise exception 'Pessoa não encontrada' using errcode = 'QFE02';
  end if;
  insert into public.lancamentos (pessoa_id, tipo, valor_centavos, descricao, criado_por)
  values (p_pessoa, 'ajuda_bracal', p_valor, v_descricao, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

-- Isenção com motivo obrigatório:
--   total      → marca que zera o restante enquanto valer (uma por vez)
--   valor      → R$ informado
--   percentual → % (em centésimos: 50% = 5000) do valor do figurino congelado, para
--                baixo; só depois do fechamento (antes, o valor ainda não existe)
create function public.lancar_isencao(
  p_pessoa uuid, p_modo text, p_valor integer, p_percentual integer, p_motivo text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := trim(coalesce(p_motivo, ''));
  v_figurino integer;
  v_valor integer := 0;
  v_id uuid;
begin
  if not public.is_gestor() then
    raise exception 'Só gestores podem lançar isenção' using errcode = '42501';
  end if;
  if length(v_motivo) not between 3 and 200 then
    raise exception 'Informe o motivo da isenção (3 a 200 caracteres)' using errcode = '22023';
  end if;
  if p_modo is null or p_modo not in ('total', 'valor', 'percentual') then
    raise exception 'Modo de isenção inválido' using errcode = '22023';
  end if;
  -- trava a pessoa: duas isenções totais ao mesmo tempo, a segunda espera e vê a primeira
  perform 1 from public.pessoas where id = p_pessoa for update;
  if not found then
    raise exception 'Pessoa não encontrada' using errcode = 'QFE02';
  end if;

  if p_modo = 'total' then
    if exists (
      select 1 from public.lancamentos l
       where l.pessoa_id = p_pessoa and l.isencao_total
         and not exists (select 1 from public.lancamentos e where e.estorno_de = l.id)
    ) then
      raise exception 'Esta pessoa já tem isenção total' using errcode = 'QFE12';
    end if;
  elsif p_modo = 'valor' then
    if p_valor is null or p_valor <= 0 then
      raise exception 'O valor tem que ser maior que zero' using errcode = '22023';
    end if;
    v_valor := p_valor;
  else
    if p_percentual is null or p_percentual not between 1 and 10000 then
      raise exception 'Percentual deve ser de 0,01%% a 100%%' using errcode = '22023';
    end if;
    if (select fechado_em from public.rateio for share) is null then
      raise exception 'Isenção em %% só depois do fechamento do rateio' using errcode = 'QFE06';
    end if;
    select valor_figurino_centavos into v_figurino from public.pessoas where id = p_pessoa;
    if v_figurino is null then
      raise exception 'Esta pessoa não tem figurino no rateio fechado' using errcode = 'QFE08';
    end if;
    v_valor := (v_figurino::bigint * p_percentual / 10000)::integer;  -- divisão inteira: para baixo
    if v_valor = 0 then
      raise exception 'O percentual dá menos de um centavo' using errcode = '22023';
    end if;
  end if;

  insert into public.lancamentos
    (pessoa_id, tipo, valor_centavos, isencao_total, percentual_centesimos, motivo, criado_por)
  values (p_pessoa, 'isencao', v_valor, p_modo = 'total',
          case when p_modo = 'percentual' then p_percentual end, v_motivo, (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.lancar_ajuda_bracal(uuid, text, integer),
  public.lancar_isencao(uuid, text, integer, integer, text) from public, anon;
grant execute on function public.lancar_ajuda_bracal(uuid, text, integer),
  public.lancar_isencao(uuid, text, integer, integer, text) to authenticated;
