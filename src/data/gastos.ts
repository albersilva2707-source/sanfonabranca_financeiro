// Gastos e custo dos figurinos. A RLS decide quem lê (Diretoria e gestor) e quem
// lança (só gestor); o custo vem das views custo_por_tipo e resumo_rateio, que
// reproduzem src/domain/rateio.ts.
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Categoria } from '@/domain/tipos';
import { mensagemErroGasto, type NovoGasto } from '@/lib/gasto';

import { supabase } from './supabase';

export const TAMANHO_PAGINA = 50;

export type Gasto = {
  id: string;
  descricao: string;
  categoria: Categoria;
  valorCentavos: number;
  data: string;
  extra: boolean;
  tipoFigurinoId: string | null;
  quantidade: number | null;
  valorUnitarioCentavos: number | null;
  tipo: { nome: string } | null;
};

const CAMPOS_GASTO =
  'id, descricao, categoria, valorCentavos:valor_centavos, data, extra, tipoFigurinoId:tipo_figurino_id, ' +
  'quantidade, valorUnitarioCentavos:valor_unitario_centavos, tipo:tipos_figurino(nome)';

export type FiltrosGastos = { tipoId?: string; categoria?: Categoria };

async function buscarPagina(filtros: FiltrosGastos, pagina: number): Promise<Gasto[]> {
  const inicio = pagina * TAMANHO_PAGINA;
  let consulta = supabase
    .from('gastos')
    .select(CAMPOS_GASTO)
    .order('data', { ascending: false })
    .order('criado_em', { ascending: false })
    .order('id')
    .range(inicio, inicio + TAMANHO_PAGINA - 1);
  if (filtros.tipoId) consulta = consulta.eq('tipo_figurino_id', filtros.tipoId);
  if (filtros.categoria) consulta = consulta.eq('categoria', filtros.categoria);
  const { data, error } = await consulta;
  if (error) throw error;
  return data as unknown as Gasto[];
}

export function useGastos(filtros: FiltrosGastos) {
  return useInfiniteQuery({
    queryKey: ['gastos', filtros.tipoId ?? null, filtros.categoria ?? null],
    queryFn: ({ pageParam }) => buscarPagina(filtros, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => (ultima.length < TAMANHO_PAGINA ? undefined : todas.length),
  });
}

export async function lancarGasto(gasto: NovoGasto): Promise<void> {
  const { error } = await supabase
    .from('gastos')
    .insert({
      descricao: gasto.descricao,
      categoria: gasto.categoria,
      valor_centavos: gasto.valorCentavos,
      data: gasto.data,
      tipo_figurino_id: gasto.tipoFigurinoId,
      quantidade: gasto.quantidade,
      valor_unitario_centavos: gasto.valorUnitarioCentavos,
    })
    .select('id');
  if (error) throw new Error(mensagemErroGasto(error));
}

/** Lançar um gasto muda na hora o custo dos figurinos (rateio aberto). */
export function useLancarGasto() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: lancarGasto,
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ['gastos'] });
      void cliente.invalidateQueries({ queryKey: ['custos'] });
    },
  });
}

// Custo dos figurinos ------------------------------------------------------------

export type CustoTipo = {
  tipoId: string;
  nome: string;
  quantidade: number;
  materiaisCentavos: number;
  parteMaterialCentavos: number;
  parteGeralCentavos: number;
  calculadoCentavos: number;
  valorFixadoCentavos: number | null;
  cobradoCentavos: number;
  diferencaCentavos: number;
};

const CAMPOS_CUSTO =
  'tipoId:tipo_id, nome, quantidade, materiaisCentavos:materiais_centavos, ' +
  'parteMaterialCentavos:parte_material_centavos, parteGeralCentavos:parte_geral_centavos, ' +
  'calculadoCentavos:calculado_centavos, valorFixadoCentavos:valor_fixado_centavos, ' +
  'cobradoCentavos:cobrado_centavos, diferencaCentavos:diferenca_centavos';

export function useCustosPorTipo() {
  return useQuery({
    queryKey: ['custos', 'por-tipo'],
    queryFn: async () => {
      const { data, error } = await supabase.from('custo_por_tipo').select(CAMPOS_CUSTO).order('nome');
      if (error) throw error;
      return data as unknown as CustoTipo[];
    },
  });
}

export function useCustoDoTipo(tipoId: string) {
  return useQuery({
    queryKey: ['custos', 'tipo', tipoId],
    queryFn: async () => {
      const { data, error } = await supabase.from('custo_por_tipo').select(CAMPOS_CUSTO).eq('tipo_id', tipoId).single();
      if (error) throw error;
      return data as unknown as CustoTipo;
    },
  });
}

export type ResumoRateio = {
  totalBrincantes: number;
  despesasGeraisCentavos: number;
  parteGeralCentavos: number;
  totalRateadoCentavos: number;
  totalCalculadoCentavos: number;
  sobraArredondamentoCentavos: number;
  totalCobradoCentavos: number;
  naoRateadoCentavos: number;
};

export function useResumoRateio() {
  return useQuery({
    queryKey: ['custos', 'resumo'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('resumo_rateio')
        .select(
          'totalBrincantes:total_brincantes, despesasGeraisCentavos:despesas_gerais_centavos, ' +
            'parteGeralCentavos:parte_geral_centavos, totalRateadoCentavos:total_rateado_centavos, ' +
            'totalCalculadoCentavos:total_calculado_centavos, sobraArredondamentoCentavos:sobra_arredondamento_centavos, ' +
            'totalCobradoCentavos:total_cobrado_centavos, naoRateadoCentavos:nao_rateado_centavos',
        )
        .single();
      if (error) throw error;
      return data as unknown as ResumoRateio;
    },
  });
}

/** Quem usa um tipo de figurino (para o detalhe do tipo). */
export function useBrincantesDoTipo(tipoId: string) {
  return useQuery({
    queryKey: ['custos', 'brincantes', tipoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pessoas')
        .select('id, nome, ativo')
        .eq('tipo_figurino_id', tipoId)
        .order('nome');
      if (error) throw error;
      return data as { id: string; nome: string; ativo: boolean }[];
    },
  });
}
