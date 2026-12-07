// Painel da Diretoria: totais (view painel_totais, somada dos saldos) e inadimplentes
// (função inadimplentes, com a data de hoje do celular). O total gasto vem do
// relatório (useRelatorio), para bater com ele. Só a Diretoria recebe dados.
import { useQuery } from '@tanstack/react-query';

import { supabase } from './supabase';

export type TotaisPainel = {
  /** Pessoas com figurino (inativos também: continuam no rateio). */
  brincantes: number;
  /** Só pagamentos: o dinheiro que entrou. */
  arrecadadoCentavos: number;
  /** Rifas, ajuda braçal e isenções. */
  abatimentosCentavos: number;
  aReceberCentavos: number;
  creditoAFavorCentavos: number;
};

export type Inadimplente = {
  pessoaId: string;
  nome: string;
  ativo: boolean;
  restanteCentavos: number;
  /** Vencimento (aaaa-mm-dd) da parcela em atraso mais antiga. */
  atrasadaDesde: string;
};

export async function buscarTotais(): Promise<TotaisPainel | null> {
  const { data, error } = await supabase
    .from('painel_totais')
    .select(
      'brincantes, arrecadadoCentavos:arrecadado_centavos, abatimentosCentavos:abatimentos_centavos, ' +
        'aReceberCentavos:a_receber_centavos, creditoAFavorCentavos:credito_a_favor_centavos',
    )
    .maybeSingle();
  if (error) throw error;
  return data as unknown as TotaisPainel | null;
}

type LinhaInadimplente = {
  pessoa_id: string;
  nome: string;
  ativo: boolean;
  restante_centavos: number;
  atrasada_desde: string;
};

export async function buscarInadimplentes(hoje: string): Promise<Inadimplente[]> {
  const { data, error } = await supabase.rpc('inadimplentes', { p_hoje: hoje });
  if (error) throw error;
  return (data as LinhaInadimplente[]).map((l) => ({
    pessoaId: l.pessoa_id,
    nome: l.nome,
    ativo: l.ativo,
    restanteCentavos: l.restante_centavos,
    atrasadaDesde: l.atrasada_desde,
  }));
}

export function useTotaisPainel() {
  return useQuery({ queryKey: ['painel', 'totais'], queryFn: buscarTotais });
}

export function useInadimplentes(hoje: string) {
  return useQuery({ queryKey: ['painel', 'inadimplentes', hoje], queryFn: () => buscarInadimplentes(hoje) });
}
