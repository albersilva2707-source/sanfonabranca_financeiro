// Regras de tela do livro-caixa (testadas em tests/lancamento.test.ts). Gravar é pelas
// RPCs lancar_pagamento e estornar_lancamento; o saldo vem da view saldo_brincante.
import { z } from 'zod';

import { isencaoPercentualEmCentavos } from '@/domain/saldo';
import type { TipoLancamento } from '@/domain/tipos';

import { formatarReais, lerReais, MAXIMO_CENTAVOS } from './money';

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

// Ajuda braçal e isenção (T13) ------------------------------------------------------

const VALOR_INVALIDO = 'Valor inválido. Exemplo: 80 ou 79,90.';

/** Valor em R$ obrigatório e maior que zero; devolve a mensagem de erro ou os centavos. */
function lerValorObrigatorio(texto: string): number | string {
  if (!texto.trim()) return 'Informe o valor.';
  const centavos = lerReais(texto);
  if (centavos === null) return VALOR_INVALIDO;
  if (centavos === 0) return 'O valor tem que ser maior que zero.';
  if (centavos > MAXIMO_CENTAVOS) return 'Valor alto demais.';
  return centavos;
}

export const esquemaAjudaBracal = z.object({ descricao: z.string(), valor: z.string() }).transform((campos, ctx) => {
  const descricao = campos.descricao.trim();
  const valor = lerValorObrigatorio(campos.valor);
  let valido = true;
  if (descricao.length < 3 || descricao.length > 200) {
    ctx.addIssue({
      code: 'custom',
      path: ['descricao'],
      message: descricao.length > 200 ? 'Use até 200 caracteres.' : 'Descreva o trabalho (pelo menos 3 letras).',
    });
    valido = false;
  }
  if (typeof valor === 'string') {
    ctx.addIssue({ code: 'custom', path: ['valor'], message: valor });
    valido = false;
  }
  if (!valido || typeof valor === 'string') return z.NEVER;
  return { descricao, valorCentavos: valor };
});

export type DadosAjudaBracal = z.output<typeof esquemaAjudaBracal>;

/** "33,33" ou "50 %" → centésimos de ponto (3333, 5000); de 0,01 a 100, até 2 casas. */
export function lerPercentual(texto: string): number | null {
  const partes = /^(\d{1,3})(?:,(\d{1,2}))?\s*%?$/.exec(texto.trim());
  if (!partes) return null;
  const centesimos = Number(partes[1]) * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
  return centesimos >= 1 && centesimos <= 10000 ? centesimos : null;
}

/** 3333 → "33,33%", 5000 → "50%", 1250 → "12,5%". */
export function formatarPercentual(centesimos: number): string {
  return `${String(centesimos / 100).replace('.', ',')}%`;
}

export type ModoIsencao = 'total' | 'valor' | 'percentual';

const PERCENTUAL_INVALIDO = 'Percentual de 0,01 a 100, com até 2 casas. Exemplo: 50 ou 33,33.';

export const esquemaIsencao = z
  .object({ modo: z.string().optional(), valor: z.string(), percentual: z.string(), motivo: z.string() })
  .transform((campos, ctx) => {
    const erro = (campo: string, message: string) => ctx.addIssue({ code: 'custom', path: [campo], message });
    const motivo = campos.motivo.trim();
    const modo = campos.modo;
    let valido = true;
    let valorCentavos = 0;
    let percentualCentesimos = 0;

    if (modo !== 'total' && modo !== 'valor' && modo !== 'percentual') {
      erro('modo', 'Escolha o tipo de isenção.');
      valido = false;
    } else if (modo === 'valor') {
      const valor = lerValorObrigatorio(campos.valor);
      if (typeof valor === 'string') {
        erro('valor', valor);
        valido = false;
      } else valorCentavos = valor;
    } else if (modo === 'percentual') {
      const percentual = lerPercentual(campos.percentual);
      if (percentual === null) {
        erro('percentual', PERCENTUAL_INVALIDO);
        valido = false;
      } else percentualCentesimos = percentual;
    }
    if (motivo.length < 3 || motivo.length > 200) {
      erro('motivo', motivo.length > 200 ? 'Use até 200 caracteres.' : 'Informe o motivo (pelo menos 3 letras).');
      valido = false;
    }

    if (!valido) return z.NEVER;
    if (modo === 'valor') return { modo, valorCentavos, motivo } as const;
    if (modo === 'percentual') return { modo, percentualCentesimos, motivo } as const;
    return { modo: 'total', motivo } as const;
  });

export type CamposIsencao = z.input<typeof esquemaIsencao>;
export type DadosIsencao = z.output<typeof esquemaIsencao>;

/** "33,33% de R$ 170,00 = R$ 56,66", ou null enquanto o percentual não vale. */
export function textoPreviaPercentual(figurinoCentavos: number, percentualTexto: string): string | null {
  const percentual = lerPercentual(percentualTexto);
  if (percentual === null) return null;
  const valor = isencaoPercentualEmCentavos(figurinoCentavos, percentual);
  return `${formatarPercentual(percentual)} de ${formatarReais(figurinoCentavos)} = ${formatarReais(valor)}`;
}

const ERROS_AJUDA: Record<string, string> = {
  '42501': 'Só gestores podem lançar ajuda braçal.',
  QFE02: 'Pessoa não encontrada.',
  '22023': 'Confira a descrição e o valor.',
};

export function mensagemErroAjudaBracal(erro: { code?: string }): string {
  return (erro.code && ERROS_AJUDA[erro.code]) || 'Não foi possível lançar a ajuda braçal. Tente de novo.';
}

const ERROS_ISENCAO: Record<string, string> = {
  QFE12: 'Esta pessoa já tem isenção total.',
  QFE06: 'Isenção em % só depois do fechamento do rateio.',
  QFE08: 'Esta pessoa não tem figurino no rateio fechado.',
  QFE02: 'Pessoa não encontrada.',
  '42501': 'Só gestores podem lançar isenção.',
  '22023': 'Confira o motivo e o valor da isenção.',
};

export function mensagemErroIsencao(erro: { code?: string }): string {
  return (erro.code && ERROS_ISENCAO[erro.code]) || 'Não foi possível lançar a isenção. Tente de novo.';
}
