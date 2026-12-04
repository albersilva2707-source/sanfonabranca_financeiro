// Situação do rateio (aberto/fechado) e o fechamento definitivo.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { mensagemErroFechamento } from '@/lib/fechamento';

import { supabase } from './supabase';

export type Rateio = {
  /** Vazio enquanto o rateio está aberto. */
  fechadoEm: string | null;
  /** Quem fechou (vem vazio para quem não pode ler aquela pessoa). */
  fechadoPor: { nome: string } | null;
};

export async function buscarRateio(): Promise<Rateio> {
  const { data, error } = await supabase
    .from('rateio')
    .select('fechadoEm:fechado_em, fechadoPor:pessoas(nome)')
    .single();
  if (error) throw error;
  return data as unknown as Rateio;
}

export function useRateio() {
  return useQuery({ queryKey: ['rateio'], queryFn: buscarRateio });
}

export async function fecharRateio(): Promise<void> {
  const { error } = await supabase.rpc('fechar_rateio');
  if (error) throw new Error(mensagemErroFechamento(error));
}

/** Fechar muda quase tudo (valores congelados, gastos novos viram extra): recarrega tudo. */
export function useFecharRateio() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: fecharRateio,
    onSuccess: () => void cliente.invalidateQueries(),
  });
}
