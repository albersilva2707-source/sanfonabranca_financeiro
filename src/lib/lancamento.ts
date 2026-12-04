// Regras de tela do livro-caixa (testadas em tests/lancamento.test.ts). Gravar é pelas
// RPCs lancar_pagamento e estornar_lancamento; o saldo vem da view saldo_brincante.
import { z } from 'zod';

import type { TipoLancamento } from '@/domain/tipos';

import { lerReais, MAXIMO_CENTAVOS } from './money';

export const esquemaPagamento = z.object({ valor: z.string() }).transform((campos, ctx) => {
  const erro = (message: string) => {
    ctx.addIssue({ code: 'custom', path: ['valor'], message });
    return z.NEVER;
  };
  if (!campos.valor.trim()) return erro('Informe o valor.');
  const valorCentavos = lerReais(campos.valor);
  if (valorCentavos === null) return erro('Valor inválido. Exemplo: 80 ou 79,90.');
  if (valorCentavos === 0) return erro('O valor tem que ser maior que zero.');
  if (valorCentavos > MAXIMO_CENTAVOS) return erro('Valor alto demais.');
  return { valorCentavos };
});

export type DadosPagamento = z.output<typeof esquemaPagamento>;

const NOME_TIPO: Record<TipoLancamento, string> = {
  pagamento: 'Pagamento',
  rifa: 'Rifa',
  ajuda_bracal: 'Ajuda braçal',
  isencao: 'Isenção parcial',
  estorno: 'Estorno',
};

export function descreverLancamento(l: { tipo: TipoLancamento; isencaoTotal: boolean }): string {
  return l.tipo === 'isencao' && l.isencaoTotal ? 'Isenção total' : NOME_TIPO[l.tipo];
}

const ERROS_PAGAMENTO: Record<string, string> = {
  '42501': 'Só gestores podem lançar pagamentos.',
  QFE02: 'Pessoa não encontrada.',
  '22023': 'O valor tem que ser maior que zero.',
};

export function mensagemErroPagamento(erro: { code?: string }): string {
  return (erro.code && ERROS_PAGAMENTO[erro.code]) || 'Não foi possível lançar o pagamento. Tente de novo.';
}

const ERROS_ESTORNO: Record<string, string> = {
  QFE01: 'Este lançamento já foi estornado.',
  QFE11: 'Um estorno não pode ser estornado.',
  QFE02: 'Lançamento não encontrado.',
  '42501': 'Só gestores podem estornar.',
  '22023': 'Informe o motivo do estorno (3 a 200 caracteres).',
};

export function mensagemErroEstornoLancamento(erro: { code?: string }): string {
  return (erro.code && ERROS_ESTORNO[erro.code]) || 'Não foi possível estornar. Tente de novo.';
}
