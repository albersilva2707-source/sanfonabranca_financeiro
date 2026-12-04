// Regras puras do relatório de gastos (testadas em tests/relatorio.test.ts).
// Total geral = total rateado − estornado depois do fechamento + GASTOS EXTRAS.
// Depois do fechamento o rateado é o congelado: um gasto do rateio estornado depois
// continua nele (já estava nos débitos) e sai do total geral numa linha à parte.
import type { Categoria } from '@/domain/tipos';

import { CATEGORIAS, ROTULO_CATEGORIA } from './gasto';

/** Uma linha da view gastos_por_categoria (sem estornados, exceto os de depois do fechamento). */
export type LinhaCategoria = {
  categoria: Categoria;
  extra: boolean;
  quantidade: number;
  totalCentavos: number;
  estornoPosFechamento: boolean;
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
  /** Gastos do rateio estornados depois do fechamento: os débitos não mudaram. */
  estornadoAposFechamento: { quantidade: number; totalCentavos: number };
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
  const estornados = linhas.filter((l) => l.estornoPosFechamento);
  const totalRateadoCentavos = soma(categorias.map((c) => c.totalCentavos));
  const totalExtrasCentavos = soma(extras.map((l) => l.totalCentavos));
  const estornadoAposFechamento = {
    quantidade: soma(estornados.map((l) => l.quantidade)),
    totalCentavos: soma(estornados.map((l) => l.totalCentavos)),
  };
  return {
    categorias,
    totalRateadoCentavos,
    naoRateadoCentavos: resumo.naoRateadoCentavos,
    sobraArredondamentoCentavos: resumo.sobraArredondamentoCentavos,
    estornadoAposFechamento,
    quantidadeExtras: soma(extras.map((l) => l.quantidade)),
    totalExtrasCentavos,
    totalGeralCentavos: totalRateadoCentavos - estornadoAposFechamento.totalCentavos + totalExtrasCentavos,
  };
}

const soma = (valores: number[]) => valores.reduce((a, b) => a + b, 0);
