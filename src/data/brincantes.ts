// Lista de brincantes com o saldo de cada um (view saldo_brincante: quem tem figurino
// ou algum lançamento). Busca por nome no servidor e carrega de 50 em 50. A RLS decide
// quem lê: a Diretoria vê todos.
import { useInfiniteQuery } from '@tanstack/react-query';

import { padraoBusca } from '@/lib/pessoa';

import { supabase } from './supabase';

export const TAMANHO_PAGINA_BRINCANTES = 50;

export type BrincanteSaldo = {
  pessoaId: string;
  nome: string;
  ativo: boolean;
  debitoCentavos: number;
  restanteCentavos: number;
  creditoAFavorCentavos: number;
  isento: boolean;
};

export async function buscarPaginaBrincantes(busca: string, pagina: number): Promise<BrincanteSaldo[]> {
  const inicio = pagina * TAMANHO_PAGINA_BRINCANTES;
  let consulta = supabase
    .from('saldo_brincante')
    .select(
      'pessoaId:pessoa_id, nome, ativo, debitoCentavos:debito_centavos, restanteCentavos:restante_centavos, ' +
        'creditoAFavorCentavos:credito_a_favor_centavos, isento',
    )
    .order('nome')
    .order('pessoa_id')
    .range(inicio, inicio + TAMANHO_PAGINA_BRINCANTES - 1);
  const padrao = padraoBusca(busca);
  if (padrao) consulta = consulta.ilike('nome', padrao);
  const { data, error } = await consulta;
  if (error) throw error;
  return data as unknown as BrincanteSaldo[];
}

/** Chave ['saldo', 'lista']: lançar, estornar e vender rifa invalidam (data/lancamentos e data/rifas). */
export function useBrincantes(busca: string) {
  const termo = busca.trim();
  return useInfiniteQuery({
    queryKey: ['saldo', 'lista', termo],
    queryFn: ({ pageParam }) => buscarPaginaBrincantes(termo, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => (ultima.length < TAMANHO_PAGINA_BRINCANTES ? undefined : todas.length),
  });
}
