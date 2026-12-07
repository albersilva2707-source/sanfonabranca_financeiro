// Rifas e vendas. Todos leem as rifas; as vendas, a Diretoria (e cada pessoa as suas).
// Gravar: rifa pela tabela (RLS: só gestor); vendas só pelas RPCs.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { type DadosRifa, mensagemErroEstornoVenda, mensagemErroRifa, mensagemErroVenda, type Parte } from '@/lib/rifa';

import { supabase } from './supabase';

export type RifaResumo = {
  id: string;
  nome: string;
  valorBilheteCentavos: number;
  /** Sem as vendas estornadas. */
  bilhetes: number;
  totalCentavos: number;
  /** Todas as vendas, também as estornadas (com venda, o valor do bilhete trava). */
  vendas: number;
};

const CAMPOS_RIFA =
  'id, nome, valorBilheteCentavos:valor_bilhete_centavos, bilhetes, totalCentavos:total_centavos, vendas';

export function useRifas() {
  return useQuery({
    queryKey: ['rifas'],
    queryFn: async () => {
      const { data, error } = await supabase.from('rifas_resumo').select(CAMPOS_RIFA).order('nome');
      if (error) throw error;
      return data as unknown as RifaResumo[];
    },
  });
}

export function useRifa(id: string) {
  return useQuery({
    queryKey: ['rifas', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('rifas_resumo').select(CAMPOS_RIFA).eq('id', id).single();
      if (error) throw error;
      return data as unknown as RifaResumo;
    },
  });
}

export type Beneficiario = { pessoaId: string; nome: string | null; valorCentavos: number };

export type VendaRifa = {
  id: string;
  vendedorId: string;
  vendedorNome: string | null;
  quantidade: number;
  valorCentavos: number;
  estornadaEm: string | null;
  motivoEstorno: string | null;
  criadoEm: string;
  /** Quem tem o crédito hoje (sem os estornados pela troca). */
  beneficiarios: Beneficiario[];
};

export function useVendasRifa(rifaId: string) {
  return useQuery({
    queryKey: ['vendas-rifa', rifaId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vendas_rifa_resumo')
        .select(
          'id, vendedorId:vendedor_id, vendedorNome:vendedor_nome, quantidade, valorCentavos:valor_centavos, ' +
            'estornadaEm:estornada_em, motivoEstorno:motivo_estorno, criadoEm:criado_em, beneficiarios',
        )
        .eq('rifa_id', rifaId)
        .order('criado_em', { ascending: false })
        .order('id');
      if (error) throw error;
      return data as unknown as VendaRifa[];
    },
  });
}

export async function salvarRifa({ id, nome, valorBilheteCentavos }: DadosRifa & { id?: string }) {
  const linha = { nome, valor_bilhete_centavos: valorBilheteCentavos };
  const tabela = supabase.from('rifas');
  const consulta = id ? tabela.update(linha).eq('id', id) : tabela.insert(linha);
  // .select() devolve as linhas gravadas: a RLS ignora em silêncio quem não pode alterar.
  const { data, error } = await consulta.select('id');
  if (error) throw new Error(mensagemErroRifa(error));
  if (!data?.length) throw new Error(mensagemErroRifa({ code: '42501' }));
}

/** Venda, troca e estorno mudam a rifa e o saldo de quem recebe (não dá para saber quem antes). */
function invalidarRifas(cliente: ReturnType<typeof useQueryClient>) {
  for (const chave of ['rifas', 'vendas-rifa', 'saldo', 'lancamentos', 'historico', 'painel']) {
    void cliente.invalidateQueries({ queryKey: [chave] });
  }
}

export function useSalvarRifa() {
  const cliente = useQueryClient();
  return useMutation({ mutationFn: salvarRifa, onSuccess: () => invalidarRifas(cliente) });
}

const paraBanco = (divisao: Parte[] | null) =>
  divisao && divisao.map((p) => ({ pessoa: p.pessoaId, valor: p.valorCentavos }));

export async function lancarVendaRifa(venda: {
  vendedorId: string;
  rifaId: string;
  quantidade: number;
  divisao: Parte[] | null;
}) {
  const { error } = await supabase.rpc('lancar_venda_rifa', {
    p_rifa: venda.rifaId,
    p_vendedor: venda.vendedorId,
    p_quantidade: venda.quantidade,
    p_divisao: paraBanco(venda.divisao),
  });
  if (error) throw new Error(mensagemErroVenda(error));
}

export function useLancarVendaRifa() {
  const cliente = useQueryClient();
  return useMutation({ mutationFn: lancarVendaRifa, onSuccess: () => invalidarRifas(cliente) });
}

export async function trocarBeneficiarios({ vendaId, divisao }: { vendaId: string; divisao: Parte[] }) {
  const { error } = await supabase.rpc('trocar_beneficiarios', { p_venda: vendaId, p_divisao: paraBanco(divisao) });
  if (error) throw new Error(mensagemErroVenda(error));
}

export function useTrocarBeneficiarios() {
  const cliente = useQueryClient();
  return useMutation({ mutationFn: trocarBeneficiarios, onSuccess: () => invalidarRifas(cliente) });
}

export async function estornarVendaRifa({ vendaId, motivo }: { vendaId: string; motivo: string }) {
  const { error } = await supabase.rpc('estornar_venda_rifa', { p_venda: vendaId, p_motivo: motivo });
  if (error) throw new Error(mensagemErroEstornoVenda(error));
}

export function useEstornarVendaRifa() {
  const cliente = useQueryClient();
  return useMutation({ mutationFn: estornarVendaRifa, onSuccess: () => invalidarRifas(cliente) });
}
