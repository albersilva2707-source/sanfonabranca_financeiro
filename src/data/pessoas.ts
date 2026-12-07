// Acesso a pessoas: lista e troca de papel e de figurino direto na tabela (a RLS decide quem pode);
// cadastro pela Edge Function cadastrar-pessoa (precisa criar o login no Auth).
import { FunctionsHttpError } from '@supabase/supabase-js';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Papel } from '@/lib/login';
import { mensagemErroCadastro, mensagemErroPapel, padraoBusca, type NovaPessoa } from '@/lib/pessoa';

import { supabase } from './supabase';

export type PessoaResumo = {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  tipoFigurinoId: string | null;
};

export const TAMANHO_PAGINA = 50;
const CAMPOS = 'id, nome, email, papel, ativo, tipoFigurinoId:tipo_figurino_id';

async function buscarPagina(busca: string, pagina: number): Promise<PessoaResumo[]> {
  const inicio = pagina * TAMANHO_PAGINA;
  let consulta = supabase
    .from('pessoas')
    .select(CAMPOS)
    .order('nome')
    .order('id')
    .range(inicio, inicio + TAMANHO_PAGINA - 1);
  const padrao = padraoBusca(busca);
  if (padrao) consulta = consulta.ilike('nome', padrao);
  const { data, error } = await consulta;
  if (error) throw error;
  return data as PessoaResumo[];
}

export function usePessoas(busca: string) {
  const termo = busca.trim();
  return useInfiniteQuery({
    queryKey: ['pessoas', termo],
    queryFn: ({ pageParam }) => buscarPagina(termo, pageParam),
    initialPageParam: 0,
    getNextPageParam: (ultima, todas) => (ultima.length < TAMANHO_PAGINA ? undefined : todas.length),
  });
}

export function usePessoa(id: string) {
  return useQuery({
    queryKey: ['pessoa', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('pessoas').select(CAMPOS).eq('id', id).single();
      if (error) throw error;
      return data as PessoaResumo;
    },
  });
}

/** Erro do cadastro já com a mensagem para mostrar na tela. */
export class ErroCadastro extends Error {
  constructor(readonly codigo: string | undefined) {
    super(mensagemErroCadastro(codigo));
  }
}

export async function cadastrar(dados: NovaPessoa): Promise<PessoaResumo> {
  const { data, error } = await supabase.functions.invoke('cadastrar-pessoa', { body: dados });
  if (error) {
    let codigo: string | undefined;
    if (error instanceof FunctionsHttpError) {
      // context é o Response da função: { error: { code, message } }
      codigo = await error.context
        .json()
        .then((corpo: { error?: { code?: string } }) => corpo.error?.code)
        .catch(() => undefined);
    }
    throw new ErroCadastro(codigo);
  }
  return (data as { pessoa: PessoaResumo }).pessoa;
}

export function useCadastrarPessoa() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: cadastrar,
    onSuccess: () => cliente.invalidateQueries({ queryKey: ['pessoas'] }),
  });
}

export type MudancasPessoa = { id: string; papel?: Papel; tipoFigurinoId?: string | null; ativo?: boolean };

/**
 * Altera papel, figurino e/ou ativo numa só gravação; só envia o que veio.
 * Inativar não mexe na dívida: débito, parcelas e histórico continuam (SPEC).
 */
export async function salvarPessoa({ id, papel, tipoFigurinoId, ativo }: MudancasPessoa): Promise<void> {
  const linha = {
    ...(papel !== undefined && { papel }),
    ...(tipoFigurinoId !== undefined && { tipo_figurino_id: tipoFigurinoId }),
    ...(ativo !== undefined && { ativo }),
  };
  // .select() devolve as linhas alteradas: a RLS ignora em silêncio quem não pode alterar.
  const { data, error } = await supabase.from('pessoas').update(linha).eq('id', id).select('id');
  if (error) throw new Error(mensagemErroPapel(error));
  if (!data?.length) throw new Error('Você não tem permissão para alterar pessoas.');
}

export function useSalvarPessoa() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: salvarPessoa,
    onSuccess: (_r, { id }) => {
      void cliente.invalidateQueries({ queryKey: ['pessoas'] });
      void cliente.invalidateQueries({ queryKey: ['pessoa', id] });
      void cliente.invalidateQueries({ queryKey: ['custos'] }); // trocar o figurino muda o rateio
      // ativo aparece no detalhe, na lista de brincantes e no painel
      void cliente.invalidateQueries({ queryKey: ['figurino-da-pessoa', id] });
      void cliente.invalidateQueries({ queryKey: ['saldo'] });
      void cliente.invalidateQueries({ queryKey: ['painel'] });
    },
  });
}
