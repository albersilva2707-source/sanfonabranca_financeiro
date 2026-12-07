// Divisão de uma venda de rifa entre beneficiários (SPEC, regras de rifa).
// O banco confere de novo: a soma tem que ser exatamente o valor da venda.
import { exigirCentavos } from './centavos';

/**
 * Partes iguais do total; o centavo que sobrar vai para o primeiro da lista
 * (R$ 50 em 3 → 16,68 + 16,66 + 16,66). Cada parte tem que ser maior que zero.
 */
export function dividirIgualmente(totalCentavos: number, pessoas: number): number[] {
  exigirCentavos(totalCentavos);
  if (!Number.isSafeInteger(pessoas) || pessoas < 1) throw new Error(`Quantidade de pessoas inválida: ${pessoas}`);
  if (pessoas > totalCentavos) throw new Error('Pessoas demais para este valor');
  const base = Math.floor(totalCentavos / pessoas);
  return Array.from({ length: pessoas }, (_, i) => (i === 0 ? totalCentavos - base * (pessoas - 1) : base));
}

/** Quanto falta para a divisão fechar com o total: 0 fecha; negativo passou. */
export function faltaNaDivisao(totalCentavos: number, partesCentavos: number[]): number {
  exigirCentavos(totalCentavos);
  partesCentavos.forEach(exigirCentavos);
  return totalCentavos - partesCentavos.reduce((soma, parte) => soma + parte, 0);
}
