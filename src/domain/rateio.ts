// Rateio do custo dos figurinos (SPEC.md, "Custo do figurino").
// Custo de um brincante = ⌈materiais do tipo ÷ brincantes do tipo⌉ + ⌈despesas gerais ÷ total de brincantes⌉
// Cada parte é arredondada para cima no centavo; a sobra fica no caixa da quadrilha.
import type { BrincanteRateio, CustoTipo, GastoRateio, Rateio, TipoFigurino } from './tipos';

type Entrada = { tipos: TipoFigurino[]; brincantes: BrincanteRateio[]; gastos: GastoRateio[] };

function exigirCentavos(valor: number): void {
  if (!Number.isSafeInteger(valor) || valor < 0) {
    throw new Error(`Valor deve ser em centavos inteiros, não negativo: ${valor}`);
  }
}

/** Divisão inteira arredondada para cima (a ≥ 0, b > 0). */
function dividirParaCima(a: number, b: number): number {
  return Math.floor((a + b - 1) / b);
}

/** Só material ligado a um tipo é gasto do figurino; o resto é despesa geral. */
function ehMaterialDoTipo(gasto: GastoRateio): gasto is GastoRateio & { tipoId: string } {
  return gasto.categoria === 'material' && gasto.tipoId !== null;
}

export function calcularRateio({ tipos, brincantes, gastos }: Entrada): Rateio {
  const quantidade = new Map<string, number>();
  const materiais = new Map<string, number>();
  for (const tipo of tipos) {
    if (tipo.valorFixadoCentavos !== null) exigirCentavos(tipo.valorFixadoCentavos);
    quantidade.set(tipo.id, 0);
    materiais.set(tipo.id, 0);
  }
  const exigirTipo = (id: string) => {
    if (!quantidade.has(id)) throw new Error(`Tipo de figurino desconhecido: ${id}`);
  };

  let totalBrincantes = 0;
  for (const b of brincantes) {
    if (b.tipoId === null) continue;
    exigirTipo(b.tipoId);
    quantidade.set(b.tipoId, quantidade.get(b.tipoId)! + 1);
    totalBrincantes++;
  }

  let despesasGeraisCentavos = 0;
  for (const gasto of gastos) {
    exigirCentavos(gasto.valorCentavos);
    if (gasto.tipoId !== null) exigirTipo(gasto.tipoId);
    if (ehMaterialDoTipo(gasto)) {
      materiais.set(gasto.tipoId, materiais.get(gasto.tipoId)! + gasto.valorCentavos);
    } else {
      despesasGeraisCentavos += gasto.valorCentavos;
    }
  }

  const parteGeralCentavos = totalBrincantes > 0 ? dividirParaCima(despesasGeraisCentavos, totalBrincantes) : 0;
  let totalRateadoCentavos = totalBrincantes > 0 ? despesasGeraisCentavos : 0;
  let naoRateadoCentavos = totalBrincantes > 0 ? 0 : despesasGeraisCentavos;
  let totalCalculadoCentavos = 0;
  let totalCobradoCentavos = 0;
  const porTipo: Record<string, CustoTipo> = {};

  for (const tipo of tipos) {
    const qtd = quantidade.get(tipo.id)!;
    const materiaisCentavos = materiais.get(tipo.id)!;
    const parteMaterialCentavos = qtd > 0 ? dividirParaCima(materiaisCentavos, qtd) : 0;
    const calculadoCentavos = qtd > 0 ? parteMaterialCentavos + parteGeralCentavos : 0;
    const cobradoCentavos = tipo.valorFixadoCentavos ?? calculadoCentavos;

    if (qtd > 0) totalRateadoCentavos += materiaisCentavos;
    else naoRateadoCentavos += materiaisCentavos;
    totalCalculadoCentavos += calculadoCentavos * qtd;
    totalCobradoCentavos += cobradoCentavos * qtd;

    porTipo[tipo.id] = {
      tipoId: tipo.id,
      quantidade: qtd,
      materiaisCentavos,
      parteMaterialCentavos,
      parteGeralCentavos: qtd > 0 ? parteGeralCentavos : 0,
      calculadoCentavos,
      cobradoCentavos,
      diferencaCentavos: cobradoCentavos - calculadoCentavos,
    };
  }

  return {
    totalBrincantes,
    despesasGeraisCentavos,
    parteGeralCentavos,
    porTipo,
    totalRateadoCentavos,
    totalCalculadoCentavos,
    sobraArredondamentoCentavos: totalCalculadoCentavos - totalRateadoCentavos,
    totalCobradoCentavos,
    naoRateadoCentavos,
  };
}

/** Valor do figurino de um brincante, ou null se ele não tem figurino atribuído. */
export function valorDoBrincante(rateio: Rateio, tipoId: string | null): number | null {
  if (tipoId === null) return null;
  return rateio.porTipo[tipoId]?.cobradoCentavos ?? null;
}
