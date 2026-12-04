// Regras de tela do parcelamento (testadas em tests/parcela.test.ts). A geração em
// si é a RPC gerar_parcelas; a divisão do valor é a mesma de valoresDasParcelas.
import { z } from 'zod';

import { MAXIMO_PARCELAS, valoresDasParcelas } from '@/domain/parcelas';
import type { StatusParcela } from '@/domain/tipos';

import { lerData } from './gasto';
import { formatarReais } from './money';

const QUANTIDADE_INVALIDA = `Escolha de 1 a ${MAXIMO_PARCELAS} parcelas.`;
const DATA_INVALIDA = 'Data inválida. Use dd/mm/aaaa.';

function lerQuantidade(texto: string): number | null {
  if (!/^\d{1,2}$/.test(texto.trim())) return null;
  const n = Number(texto.trim());
  return n >= 1 && n <= MAXIMO_PARCELAS ? n : null;
}

export const esquemaParcelamento = z
  .object({ quantidade: z.string(), primeiroVencimento: z.string() })
  .transform((campos, ctx) => {
    const quantidade = lerQuantidade(campos.quantidade);
    const primeiroVencimento = lerData(campos.primeiroVencimento);
    if (quantidade === null) ctx.addIssue({ code: 'custom', path: ['quantidade'], message: QUANTIDADE_INVALIDA });
    if (primeiroVencimento === null) {
      ctx.addIssue({ code: 'custom', path: ['primeiroVencimento'], message: DATA_INVALIDA });
    }
    if (quantidade === null || primeiroVencimento === null) return z.NEVER;
    return { quantidade, primeiroVencimento };
  });

export type CamposParcelamento = z.input<typeof esquemaParcelamento>;
export type DadosParcelamento = z.output<typeof esquemaParcelamento>;

export const esquemaVencimento = z.object({ vencimento: z.string() }).transform((campos, ctx) => {
  const vencimento = lerData(campos.vencimento);
  if (vencimento === null) {
    ctx.addIssue({ code: 'custom', path: ['vencimento'], message: DATA_INVALIDA });
    return z.NEVER;
  }
  return { vencimento };
});

/** "2 × R$ 56,66 + 1 × R$ 56,68", ou null enquanto a quantidade não vale. */
export function textoPrevia(totalCentavos: number, quantidadeTexto: string): string | null {
  const quantidade = lerQuantidade(quantidadeTexto);
  if (quantidade === null || quantidade > totalCentavos) return null;
  const valores = valoresDasParcelas(totalCentavos, quantidade);
  const [primeiro] = valores;
  const ultimo = valores[valores.length - 1];
  if (primeiro === ultimo) return `${quantidade} × ${formatarReais(primeiro)}`;
  return `${quantidade - 1} × ${formatarReais(primeiro)} + 1 × ${formatarReais(ultimo)}`;
}

/** Em texto, não só cor; atrasada em maiúsculas para chamar atenção. */
export const ROTULO_STATUS: Record<StatusParcela, string> = {
  aberta: 'Aberta',
  parcial: 'Parcial',
  paga: 'Paga',
  atrasada: 'ATRASADA',
};

const ERROS_PARCELAMENTO: Record<string, string> = {
  QFE06: 'O rateio ainda está aberto: feche antes de parcelar.',
  QFE07: 'Esta pessoa já foi parcelada.',
  QFE08: 'Esta pessoa não tem figurino no rateio fechado.',
  '42501': 'Só gestores podem parcelar.',
  '22023': 'Confira a quantidade de parcelas e o vencimento.',
};

export function mensagemErroParcelamento(erro: { code?: string }): string {
  return (erro.code && ERROS_PARCELAMENTO[erro.code]) || 'Não foi possível parcelar. Tente de novo.';
}

export function mensagemErroVencimento(erro: { code?: string }): string {
  if (erro.code === '42501') return 'Só gestores podem mudar o vencimento.';
  return 'Não foi possível mudar o vencimento. Tente de novo.';
}

const doisDigitos = (n: number) => n.toString().padStart(2, '0');

/** Hoje no fuso do celular, como aaaa-mm-dd (decide o que está atrasado). */
export function hojeIso(agora = new Date()): string {
  return `${agora.getFullYear()}-${doisDigitos(agora.getMonth() + 1)}-${doisDigitos(agora.getDate())}`;
}
