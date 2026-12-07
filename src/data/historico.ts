// Histórico de lançamentos (view historico_lancamentos). A RLS decide quem lê: a
// Diretoria vê todos; o brincante, só os seus, mesmo que peça os de outra pessoa.
// Carrega aos poucos (páginas de 30), do mais recente para o mais antigo.
import { useInfiniteQuery } from '@tanstack/react-query';

import type { TipoLancamento } from '@/domain/tipos';
import { inicioDoPeriodo, type Periodo, type Vinculo } from '@/lib/historico';

import { supabase } from './supabase';

export const TAMANHO_PAGINA_HISTORICO = 30;

export type FiltrosHistorico = { pessoaId?: string; tipo?: TipoLancamento; periodo?: Periodo };

export type ItemHistorico = Vinculo & {
  id: string;
  pessoaId: string;
  pessoaNome: string;
  tipo: TipoLancamento;
  valorCentavos: number;
  isencaoTotal: boolean;
  motivo: string | null;
  descricao: string | null;
  percentualCentesimos: number | null;
  criadoEm: string;
  /** Quem lançou (só nomes da Diretoria saem do banco). */
  autorNome: string | null;
  rifaNome: string | null;
  /** Vem vazio para quem não pode ver a venda (o brincante que só recebeu o crédito). */
  vendedorNome: string | null;
};

const CAMPOS =
  'id, pessoaId:pessoa_id, pessoaNome:pessoa_nome, tipo, valorCentavos:valor_centavos, ' +
  'isencaoTotal:isencao_total, motivo, descricao, percentualCentesimos:percentual_centesimos, ' +
  'criadoEm:criado_em, autorNome:autor_nome, rifaNome:rifa_nome, vendedorNome:vendedor_nome, ' +
  'estornoDe:estorno_de, originalTipo:original_tipo, originalIsencaoTotal:original_isencao_total, ' +
  'originalValorCentavos:original_valor_centavos, originalCriadoEm:original_criado_em, ' +
  'estornoId:estorno_id, estornadoEm:estornado_em, estornadoPorNome:estornado_por_nome, ' +
  'motivoEstorno:motivo_estorno';

export async function buscarPaginaHistorico(
  filtros: FiltrosHistorico,
  pagina: number,
  agora = new Date(),
): Promise<ItemHistorico[]> {
  const inicio = pagina * TAMANHO_PAGINA_HISTORICO;
  let consulta = supabase
    .from('historico_lancamentos')
    .select(CAMPOS)
    // mesma ordem do índice lancamentos_criado_idx; o id desempata
    .order('criado_em', { ascending: false })
    .order('id', { ascending: true })
    .range(inicio, inicio + TAMANHO_PAGINA_HISTORICO - 1);
  if (filtros.pessoaId) consulta = consulta.eq('pessoa_id', filtros.pessoaId);
  if (filtros.tipo) consulta = consulta.eq('tipo', filtros.tipo);
  if (filtros.periodo) consulta = consulta.gte('criado_em', inicioDoPeriodo(filtros.periodo, agora));
  const { data, error } = await consulta;
  if (error) throw error;
  return data as unknown as ItemHistorico[];
}

export function useHistorico(filtros: FiltrosHistorico) {
  return useInfiniteQuery({
    queryKey: ['historico', filtros],
    queryFn: ({ pageParam }) => buscarPaginaHistorico(filtros, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => (ultima.length < TAMANHO_PAGINA_HISTORICO ? undefined : todas.length),
  });
}
