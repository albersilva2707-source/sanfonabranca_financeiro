// Relatório de gastos: somas por categoria (view gastos_por_categoria) + sobra e
// não rateado (resumo_rateio). A lista de GASTOS EXTRAS vem de useGastos.
import { useQuery } from '@tanstack/react-query';

import { montarRelatorio, type LinhaCategoria } from '@/lib/relatorio';

import { useResumoRateio } from './gastos';
import { supabase } from './supabase';

export async function buscarGastosPorCategoria(): Promise<LinhaCategoria[]> {
  const { data, error } = await supabase
    .from('gastos_por_categoria')
    .select('categoria, extra, quantidade, totalCentavos:total_centavos, estornoPosFechamento:estorno_pos_fechamento');
  if (error) throw error;
  return data as unknown as LinhaCategoria[];
}

/** Chave sob 'custos': lançar ou estornar um gasto já invalida o relatório. */
export function useRelatorio() {
  const linhas = useQuery({
    queryKey: ['custos', 'por-categoria'],
    queryFn: buscarGastosPorCategoria,
  });
  const resumo = useResumoRateio();
  return {
    data: linhas.data && resumo.data ? montarRelatorio(linhas.data, resumo.data) : undefined,
    isPending: linhas.isPending || resumo.isPending,
    isError: linhas.isError || resumo.isError,
    refetch: () => {
      void linhas.refetch();
      void resumo.refetch();
    },
  };
}
