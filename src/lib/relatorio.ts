// Regras puras do relatório de gastos (testadas em tests/relatorio.test.ts).
// Total rateado (gastos de antes do fechamento) + GASTOS EXTRAS = total geral.
import type { Categoria } from '@/domain/tipos';

import { CATEGORIAS, ROTULO_CATEGORIA } from './gasto';

/** Uma linha da view gastos_por_categoria (só gastos não estornados). */
export type LinhaCategoria = {
  categoria: Categoria;
  extra: boolean;
  quantidade: number;
  totalCentavos: number;
};

export type ItemCategoria = {
  categoria: Categoria;
  rotulo: string;
  quantidade: number;
  totalCentavos: number;
};

export type Relatorio = {
  /** Gastos do rateio por categoria: as 5 da spec, sempre na mesma ordem. */
  categorias: ItemCategoria[];
  totalRateadoCentavos: number;
  /** Parte do total rateado que ainda não tem quem pague (tipo sem brincantes). */
  naoRateadoCentavos: number;
  sobraArredondamentoCentavos: number;
  quantidadeExtras: number;
  totalExtrasCentavos: number;
  totalGeralCentavos: number;
};

export function montarRelatorio(
  linhas: LinhaCategoria[],
  resumo: { sobraArredondamentoCentavos: number; naoRateadoCentavos: number },
): Relatorio {
  const categorias = CATEGORIAS.map((categoria) => {
    const doRateio = linhas.filter((l) => !l.extra && l.categoria === categoria);
    return {
      categoria,
      rotulo: ROTULO_CATEGORIA[categoria],
      quantidade: soma(doRateio.map((l) => l.quantidade)),
      totalCentavos: soma(doRateio.map((l) => l.totalCentavos)),
    };
  });
  const extras = linhas.filter((l) => l.extra);
  const totalRateadoCentavos = soma(categorias.map((c) => c.totalCentavos));
  const totalExtrasCentavos = soma(extras.map((l) => l.totalCentavos));
  return {
    categorias,
    totalRateadoCentavos,
    naoRateadoCentavos: resumo.naoRateadoCentavos,
    sobraArredondamentoCentavos: resumo.sobraArredondamentoCentavos,
    quantidadeExtras: soma(extras.map((l) => l.quantidade)),
    totalExtrasCentavos,
    totalGeralCentavos: totalRateadoCentavos + totalExtrasCentavos,
  };
}

const soma = (valores: number[]) => valores.reduce((a, b) => a + b, 0);
