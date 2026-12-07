// Livro-caixa e saldo. A RLS decide quem lê (Diretoria tudo, cada pessoa o próprio);
// gravar é só pelas RPCs lancar_pagamento, lancar_ajuda_bracal, lancar_isencao e
// estornar_lancamento (só gestor).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Saldo, TipoLancamento } from '@/domain/tipos';
import {
  type DadosIsencao,
  mensagemErroAjudaBracal,
  mensagemErroEstornoLancamento,
  mensagemErroIsencao,
  mensagemErroPagamento,
} from '@/lib/lancamento';

import { supabase } from './supabase';

export async function buscarSaldo(pessoaId: string): Promise<Saldo | null> {
  const { data, error } = await supabase
    .from('saldo_brincante')
    .select(
      'debitoCentavos:debito_centavos, pagoCentavos:pago_centavos, abatimentosCentavos:abatimentos_centavos, ' +
        'creditosCentavos:creditos_centavos, restanteCentavos:restante_centavos, ' +
        'creditoAFavorCentavos:credito_a_favor_centavos, isento',
    )
    .eq('pessoa_id', pessoaId)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as Saldo | null;
}

/** null = pessoa sem figurino e sem lançamento (não aparece na view). */
export function useSaldo(pessoaId: string) {
  return useQuery({ queryKey: ['saldo', pessoaId], queryFn: () => buscarSaldo(pessoaId) });
}

export type LancamentoDetalhe = {
  id: string;
  tipo: TipoLancamento;
  valorCentavos: number;
  isencaoTotal: boolean;
  estornoDe: string | null;
  motivo: string | null;
  /** Ajuda braçal: o trabalho feito. */
  descricao: string | null;
  /** Isenção em %: centésimos de ponto (3333 = 33,33%); o valor já vem em R$. */
  percentualCentesimos: number | null;
  criadoEm: string;
  /** Vem vazio para quem não pode ler a pessoa que lançou (brincante). */
  criadoPor: { nome: string } | null;
};

export async function buscarLancamentos(pessoaId: string): Promise<LancamentoDetalhe[]> {
  const { data, error } = await supabase
    .from('lancamentos')
    .select(
      'id, tipo, valorCentavos:valor_centavos, isencaoTotal:isencao_total, estornoDe:estorno_de, motivo, descricao, ' +
        'percentualCentesimos:percentual_centesimos, ' +
        'criadoEm:criado_em, criadoPor:pessoas!lancamentos_criado_por_fkey(nome)',
    )
    .eq('pessoa_id', pessoaId)
    .order('criado_em', { ascending: false })
    .order('id');
  if (error) throw error;
  return data as unknown as LancamentoDetalhe[];
}

export function useLancamentos(pessoaId: string) {
  return useQuery({ queryKey: ['lancamentos', pessoaId], queryFn: () => buscarLancamentos(pessoaId) });
}

/** Lançar ou estornar muda saldo, parcelas e lista da pessoa, e o histórico. */
function invalidarPessoa(cliente: ReturnType<typeof useQueryClient>, pessoaId: string) {
  void cliente.invalidateQueries({ queryKey: ['saldo', pessoaId] });
  void cliente.invalidateQueries({ queryKey: ['lancamentos', pessoaId] });
  void cliente.invalidateQueries({ queryKey: ['historico'] });
  void cliente.invalidateQueries({ queryKey: ['painel'] });
  void cliente.invalidateQueries({ queryKey: ['saldo', 'lista'] });
}

export async function lancarPagamento({ pessoaId, valorCentavos }: { pessoaId: string; valorCentavos: number }) {
  const { error } = await supabase.rpc('lancar_pagamento', { p_pessoa: pessoaId, p_valor: valorCentavos });
  if (error) throw new Error(mensagemErroPagamento(error));
}

export function useLancarPagamento() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: lancarPagamento,
    onSuccess: (_r, { pessoaId }) => invalidarPessoa(cliente, pessoaId),
  });
}

export async function lancarAjudaBracal({
  pessoaId,
  descricao,
  valorCentavos,
}: {
  pessoaId: string;
  descricao: string;
  valorCentavos: number;
}) {
  const { error } = await supabase.rpc('lancar_ajuda_bracal', {
    p_pessoa: pessoaId,
    p_descricao: descricao,
    p_valor: valorCentavos,
  });
  if (error) throw new Error(mensagemErroAjudaBracal(error));
}

export function useLancarAjudaBracal() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: lancarAjudaBracal,
    onSuccess: (_r, { pessoaId }) => invalidarPessoa(cliente, pessoaId),
  });
}

export async function lancarIsencao(dados: DadosIsencao & { pessoaId: string }) {
  const { error } = await supabase.rpc('lancar_isencao', {
    p_pessoa: dados.pessoaId,
    p_modo: dados.modo,
    p_valor: dados.modo === 'valor' ? dados.valorCentavos : null,
    p_percentual: dados.modo === 'percentual' ? dados.percentualCentesimos : null,
    p_motivo: dados.motivo,
  });
  if (error) throw new Error(mensagemErroIsencao(error));
}

export function useLancarIsencao() {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: lancarIsencao,
    onSuccess: (_r, { pessoaId }) => invalidarPessoa(cliente, pessoaId),
  });
}

export async function estornarLancamento({ id, motivo }: { id: string; motivo: string }) {
  const { error } = await supabase.rpc('estornar_lancamento', { p_lancamento: id, p_motivo: motivo });
  if (error) throw new Error(mensagemErroEstornoLancamento(error));
}

export function useEstornarLancamento(pessoaId: string) {
  const cliente = useQueryClient();
  return useMutation({
    mutationFn: estornarLancamento,
    onSuccess: () => invalidarPessoa(cliente, pessoaId),
  });
}
