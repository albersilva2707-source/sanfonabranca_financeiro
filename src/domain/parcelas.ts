// Situação de cada parcela (SPEC.md, "Saldo do brincante" e "Parcelas").
// Pagamentos quitam da parcela mais antiga para a mais nova; os outros créditos
// (rifa, ajuda braçal, isenção) quitam a partir das parcelas finais, encurtando o
// parcelamento. Se sobrar crédito, o pagamento tem a preferência em cada parcela.
import { exigirCentavos } from './centavos';
import type { Parcela, ParcelaSituacao, StatusParcela } from './tipos';

const DATA = /^\d{4}-\d{2}-\d{2}$/;

function exigirData(data: string): void {
  if (!DATA.test(data)) throw new Error(`Data deve ser aaaa-mm-dd: ${data}`);
}

export function distribuirNasParcelas({
  parcelas,
  pagoCentavos,
  abatimentosCentavos,
  hoje,
}: {
  parcelas: Parcela[];
  pagoCentavos: number;
  abatimentosCentavos: number;
  /** Data de hoje (aaaa-mm-dd) no fuso de quem vê: decide o que está atrasado. */
  hoje: string;
}): ParcelaSituacao[] {
  exigirCentavos(pagoCentavos);
  exigirCentavos(abatimentosCentavos);
  exigirData(hoje);
  for (const p of parcelas) {
    exigirCentavos(p.valorCentavos);
    if (p.valorCentavos === 0) throw new Error(`Parcela ${p.id} sem valor`);
    exigirData(p.vencimento);
  }

  // aaaa-mm-dd ordena como texto
  const ordenadas = [...parcelas].sort((a, b) =>
    a.vencimento === b.vencimento ? a.numero - b.numero : a.vencimento < b.vencimento ? -1 : 1,
  );

  const pago = new Array<number>(ordenadas.length).fill(0);
  let sobra = pagoCentavos;
  for (let i = 0; i < ordenadas.length && sobra > 0; i++) {
    pago[i] = Math.min(sobra, ordenadas[i].valorCentavos);
    sobra -= pago[i];
  }

  const abatido = new Array<number>(ordenadas.length).fill(0);
  sobra = abatimentosCentavos;
  for (let i = ordenadas.length - 1; i >= 0 && sobra > 0; i--) {
    abatido[i] = Math.min(sobra, ordenadas[i].valorCentavos - pago[i]);
    sobra -= abatido[i];
  }

  return ordenadas.map((p, i) => {
    const restanteCentavos = p.valorCentavos - pago[i] - abatido[i];
    return {
      ...p,
      pagoCentavos: pago[i],
      abatidoCentavos: abatido[i],
      restanteCentavos,
      status: status(restanteCentavos, pago[i] + abatido[i], p.vencimento < hoje),
    };
  });
}

function status(restante: number, coberto: number, vencida: boolean): StatusParcela {
  if (restante === 0) return 'paga';
  if (vencida) return 'atrasada';
  return coberto > 0 ? 'parcial' : 'aberta';
}

export const MAXIMO_PARCELAS = 12;

/**
 * Valor de cada parcela, igual ao gerar_parcelas do banco: total ÷ quantidade para
 * baixo, e o centavo de ajuste vai na última (R$ 170 em 3 → 56,66 + 56,66 + 56,68).
 */
export function valoresDasParcelas(totalCentavos: number, quantidade: number): number[] {
  exigirCentavos(totalCentavos);
  if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > MAXIMO_PARCELAS) {
    throw new Error(`Quantidade de parcelas inválida: ${quantidade}`);
  }
  if (quantidade > totalCentavos) throw new Error('Parcelas demais para este valor');
  const base = Math.floor(totalCentavos / quantidade);
  return Array.from({ length: quantidade }, (_, i) =>
    i === quantidade - 1 ? totalCentavos - base * (quantidade - 1) : base,
  );
}
