// Parcelas e figurino de uma pessoa. A RLS decide quem lê (Diretoria todas, cada
// pessoa as próprias); gerar é a RPC gerar_parcelas e só o gestor muda vencimento.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Parcela } from '@/domain/tipos';
import { mensagemErroParcelamento, mensagemErroVencimento, type DadosParcelamento } from '@/lib/parcela';

import { supabase } from './supabase';

export type FigurinoDaPessoa = {
  id: string;
  nome: string;
  ativo: boolean;
  /** Débito congelado no fechamento; vazio com o rateio aberto ou sem figurino. */
  valorFigurinoCentavos: number | null;
  tipo: { nome: string } | null;
};

export async function buscarFigurinoDaPessoa(id: string): Promise<FigurinoDaPessoa> {
  const { data, error } = await supabase
    .from('pessoas')
    .select('id, nome, ativo, valorFigurinoCentavos:valor_figurino_centavos, tipo:tipos_figurino(nome)')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data as unknown as FigurinoDaPessoa;
}

export function useFigurinoDaPessoa(id: string) {
  return useQuery({ queryKey: ['figurino-da-pessoa', id], queryFn: () => buscarFigurinoDaPessoa(id) });
}

export async function buscarParcelas(pessoaId: string): Promise<Parcela[]> {
  const { data, error } = await supabase
    .from('parcelas')
    .select('id, numero, vencimento, valorCentavos:valor_centavos')
    .eq('pessoa_id', pessoaId)
    .order('vencimento')
    .order('numero');
  if (error) throw error;
  return data as unknown as Parcela[];
}

export function useParcelas(pessoaId: string) {
  return useQuery({ queryKey: ['parcelas', pessoaId], queryFn: () => buscarParcelas(pessoaId) });
}

export async function gerarParcelas({
  pessoaId,
  quantidade,
  primeiroVencimento,
}: DadosParcelamento & { pessoaId: string }): Promise<void> {
  const { error } = await supabase.rpc('gerar_parcelas', {
    p_pessoa: pessoaId,
    p_quantidade: quantidade,
    p_primeiro_vencimento: primeiroVencimento,
  });
  if (error) throw new Error(mensagemErroParcelamento(error));
}

export function useGerarParcelas(pessoaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: (dados: DadosParcelamento) => gerarParcelas({ pessoaId, ...dados }),
    // parcelas e vencimentos mudam quem está em atraso no painel
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ['parcelas', pessoaId] });
      void cliente.invalidateQueries({ queryKey: ['painel'] });
    },
  });
}

export async function alterarVencimento({ id, vencimento }: { id: string; vencimento: string }): Promise<void> {
  // .select() devolve a linha gravada: a RLS ignora em silêncio quem não pode alterar.
  const { data, error } = await supabase.from('parcelas').update({ vencimento }).eq('id', id).select('id');
  if (error) throw new Error(mensagemErroVencimento(error));
  if (!data?.length) throw new Error(mensagemErroVencimento({ code: '42501' }));
}

export function useAlterarVencimento(pessoaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: alterarVencimento,
    // parcelas e vencimentos mudam quem está em atraso no painel
    onSuccess: () => {
      void cliente.invalidateQueries({ queryKey: ['parcelas', pessoaId] });
      void cliente.invalidateQueries({ queryKey: ['painel'] });
    },
  });
}
