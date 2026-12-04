// Saldo do brincante (SPEC.md, "Saldo do brincante"), derivado do livro-caixa.
//   Débito    = valor do figurino
//   Créditos  = pagamentos + rifas + ajuda braçal + isenções
//   Restante  = Débito − Créditos (nunca negativo; o excedente é crédito a favor)
// Estorno anula o lançamento original. Isenção total zera o restante enquanto valer.
import { exigirCentavos } from './centavos';
import type { Lancamento, Saldo } from './tipos';

/** Lançamentos que contam: sem os estornados e sem os próprios estornos. */
export function lancamentosValidos(lancamentos: Lancamento[]): Lancamento[] {
  const porId = new Map(lancamentos.map((l) => [l.id, l]));
  const estornados = new Set<string>();
  for (const l of lancamentos) {
    if (l.tipo !== 'estorno') continue;
    const original = l.estornoDe === null ? undefined : porId.get(l.estornoDe);
    if (!original) throw new Error(`Estorno ${l.id} aponta para um lançamento desconhecido`);
    if (original.tipo === 'estorno') throw new Error(`Estorno ${l.id} aponta para outro estorno`);
    if (estornados.has(original.id)) throw new Error(`Lançamento ${original.id} estornado duas vezes`);
    estornados.add(original.id);
  }
  return lancamentos.filter((l) => l.tipo !== 'estorno' && !estornados.has(l.id));
}

export function calcularSaldo({
  debitoCentavos,
  lancamentos,
}: {
  debitoCentavos: number;
  lancamentos: Lancamento[];
}): Saldo {
  exigirCentavos(debitoCentavos);
  let pagoCentavos = 0;
  let outrosCentavos = 0;
  let isento = false;
  for (const l of lancamentosValidos(lancamentos)) {
    if (l.tipo === 'isencao' && l.isencaoTotal) {
      isento = true;
      continue;
    }
    exigirCentavos(l.valorCentavos);
    if (l.tipo === 'pagamento') pagoCentavos += l.valorCentavos;
    else outrosCentavos += l.valorCentavos;
  }

  const semIsencaoTotal = pagoCentavos + outrosCentavos;
  // a isenção total vale exatamente o que falta: nunca gera crédito a favor
  const isencaoTotalCentavos = isento ? Math.max(0, debitoCentavos - semIsencaoTotal) : 0;
  const abatimentosCentavos = outrosCentavos + isencaoTotalCentavos;
  const creditosCentavos = pagoCentavos + abatimentosCentavos;
  return {
    debitoCentavos,
    pagoCentavos,
    abatimentosCentavos,
    creditosCentavos,
    restanteCentavos: Math.max(0, debitoCentavos - creditosCentavos),
    creditoAFavorCentavos: Math.max(0, creditosCentavos - debitoCentavos),
    isento,
  };
}

/**
 * Isenção parcial em %, convertida em R$ no lançamento: sobre o valor do figurino,
 * arredondada para baixo. Percentual em centésimos de ponto (50% = 5000), de 1 a 10000.
 */
export function isencaoPercentualEmCentavos(debitoCentavos: number, percentualCentesimos: number): number {
  exigirCentavos(debitoCentavos);
  if (!Number.isSafeInteger(percentualCentesimos) || percentualCentesimos < 1 || percentualCentesimos > 10000) {
    throw new Error(`Percentual inválido: ${percentualCentesimos}`);
  }
  return Math.floor((debitoCentavos * percentualCentesimos) / 10000);
}
