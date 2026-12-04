// Tipos de figurino direto na tabela: a RLS decide quem lê (Diretoria todos,
// brincante só o seu) e quem grava (só gestor).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { mensagemErroTipo, type DadosTipo } from '@/lib/tipo';

import { supabase } from './supabase';

export type Tipo = { id: string; nome: string; valorFixadoCentavos: number | null };

const CAMPOS = 'id, nome, valorFixadoCentavos:valor_fixado_centavos';

/** Poucos tipos por quadrilha (Dama, Cavalheiro, Noiva...): vem tudo de uma vez. */
export function useTipos() {
  return useQuery({
    queryKey: ['tipos'],
    queryFn: async () => {
      const { data, error } = await supabase.from('tipos_figurino').select(CAMPOS).order('nome');
      if (error) throw error;
      return data as Tipo[];
    },
  });
}

export function useTipo(id: string | undefined) {
  return useQuery({
    queryKey: ['tipo', id],
    enabled: id !== undefined,
    queryFn: async () => {
      const { data, error } = await supabase.from('tipos_figurino').select(CAMPOS).eq('id', id!).single();
      if (error) throw error;
      return data as Tipo;
    },
  });
}

/** Cria (sem id) ou altera (com id) um tipo. */
export async function salvarTipo({ id, nome, valorFixadoCentavos }: DadosTipo & { id?: string }): Promise<Tipo> {
  const linha = { nome, valor_fixado_centavos: valorFixadoCentavos };
  const tabela = supabase.from('tipos_figurino');
  const consulta = id ? tabela.update(linha).eq('id', id) : tabela.insert(linha);
  // .select() devolve as linhas gravadas: a RLS ignora em silêncio quem não pode alterar.
  const { data, error } = await consulta.select(CAMPOS);
  if (error) throw new Error(mensagemErroTipo(error));
  if (!data?.length) throw new Error(mensagemErroTipo({ code: '42501' }));
  return data[0] as Tipo;
}

export function useSalvarTipo() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: salvarTipo,
    onSuccess: (tipo) => {
      void cliente.invalidateQueries({ queryKey: ['tipos'] });
      void cliente.invalidateQueries({ queryKey: ['tipo', tipo.id] });
      void cliente.invalidateQueries({ queryKey: ['custos'] }); // nome e valor fixado aparecem no custo
    },
  });
}
