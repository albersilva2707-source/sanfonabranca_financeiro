import { montarRelatorio, type LinhaCategoria } from '@/lib/relatorio';

const RESUMO = { sobraArredondamentoCentavos: 2, naoRateadoCentavos: 0 };

const linha = (l: Partial<LinhaCategoria>): LinhaCategoria => ({
  categoria: 'material',
  extra: false,
  quantidade: 1,
  totalCentavos: 0,
  ...l,
});

describe('montarRelatorio', () => {
  it('lista as 5 categorias na ordem da spec, com zero nas que não têm gasto', () => {
    const r = montarRelatorio(
      [
        linha({
          categoria: 'alimentacao',
          quantidade: 2,
          totalCentavos: 10000,
        }),
      ],
      RESUMO,
    );

    expect(r.categorias.map((c) => [c.rotulo, c.quantidade, c.totalCentavos])).toEqual([
      ['Material', 0, 0],
      ['Transporte', 0, 0],
      ['Combustível', 0, 0],
      ['Alimentação', 2, 10000],
      ['Outras despesas', 0, 0],
    ]);
  });

  it('separa os gastos extras: total rateado + GASTOS EXTRAS = total geral', () => {
    const r = montarRelatorio(
      [
        linha({ categoria: 'material', quantidade: 2, totalCentavos: 150000 }),
        linha({ categoria: 'transporte', quantidade: 1, totalCentavos: 80000 }),
        linha({
          categoria: 'alimentacao',
          extra: true,
          quantidade: 1,
          totalCentavos: 10000,
        }),
        linha({
          categoria: 'material',
          extra: true,
          quantidade: 3,
          totalCentavos: 4500,
        }),
      ],
      RESUMO,
    );

    expect(r.totalRateadoCentavos).toBe(230000);
    expect(r.categorias.find((c) => c.categoria === 'material')?.totalCentavos).toBe(150000);
    expect(r.totalExtrasCentavos).toBe(14500);
    expect(r.quantidadeExtras).toBe(4);
    expect(r.totalGeralCentavos).toBe(244500);
    expect(r.totalRateadoCentavos + r.totalExtrasCentavos).toBe(r.totalGeralCentavos);
  });

  it('traz a sobra de arredondamento e o que ainda não tem quem pague', () => {
    const r = montarRelatorio([linha({ categoria: 'outras', totalCentavos: 10000 })], {
      sobraArredondamentoCentavos: 2,
      naoRateadoCentavos: 500,
    });

    expect(r.sobraArredondamentoCentavos).toBe(2);
    expect(r.naoRateadoCentavos).toBe(500);
  });

  it('sem gasto nenhum, tudo zero', () => {
    const r = montarRelatorio([], {
      sobraArredondamentoCentavos: 0,
      naoRateadoCentavos: 0,
    });

    expect(r.categorias.every((c) => c.totalCentavos === 0 && c.quantidade === 0)).toBe(true);
    expect([r.totalRateadoCentavos, r.totalExtrasCentavos, r.totalGeralCentavos, r.quantidadeExtras]).toEqual([
      0, 0, 0, 0,
    ]);
  });
});
