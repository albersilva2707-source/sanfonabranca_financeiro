import { calcularRateio, valorDoBrincante } from '@/domain/rateio';
import type { BrincanteRateio, GastoRateio, TipoFigurino } from '@/domain/tipos';

const DAMA: TipoFigurino = { id: 'dama', valorFixadoCentavos: null };
const CAVALHEIRO: TipoFigurino = { id: 'cavalheiro', valorFixadoCentavos: null };

function brincantes(tipoId: string | null, quantidade: number, ativo = true): BrincanteRateio[] {
  return Array.from({ length: quantidade }, () => ({ tipoId, ativo }));
}

describe('exemplo da spec (critério 2)', () => {
  // 10 damas, 40 brincantes, R$ 1.500 de material de dama, R$ 800 de despesas gerais
  const gastos: GastoRateio[] = [
    { valorCentavos: 150000, categoria: 'material', tipoId: 'dama' },
    { valorCentavos: 30000, categoria: 'combustivel', tipoId: null },
    { valorCentavos: 30000, categoria: 'alimentacao', tipoId: null },
    { valorCentavos: 20000, categoria: 'outras', tipoId: null },
  ];
  const rateio = calcularRateio({
    tipos: [DAMA, CAVALHEIRO],
    brincantes: [...brincantes('dama', 10), ...brincantes('cavalheiro', 30)],
    gastos,
  });

  it('cada dama paga R$ 150 de material + R$ 20 de despesas gerais = R$ 170', () => {
    expect(rateio.porTipo.dama).toMatchObject({
      quantidade: 10,
      materiaisCentavos: 150000,
      parteMaterialCentavos: 15000,
      parteGeralCentavos: 2000,
      calculadoCentavos: 17000,
      cobradoCentavos: 17000,
    });
  });

  it('cavalheiro sem material paga só a parte geral', () => {
    expect(rateio.porTipo.cavalheiro.calculadoCentavos).toBe(2000);
  });

  it('soma total: tudo foi rateado, sem sobra', () => {
    expect(rateio.totalBrincantes).toBe(40);
    expect(rateio.despesasGeraisCentavos).toBe(80000);
    expect(rateio.totalRateadoCentavos).toBe(230000);
    expect(rateio.totalCalculadoCentavos).toBe(230000);
    expect(rateio.sobraArredondamentoCentavos).toBe(0);
  });
});

describe('arredondamento (critério 2c)', () => {
  it('R$ 100 de despesa geral para 3 brincantes: R$ 33,34 cada e R$ 0,02 de sobra', () => {
    const rateio = calcularRateio({
      tipos: [DAMA],
      brincantes: brincantes('dama', 3),
      gastos: [{ valorCentavos: 10000, categoria: 'alimentacao', tipoId: null }],
    });
    expect(rateio.porTipo.dama.calculadoCentavos).toBe(3334);
    expect(rateio.sobraArredondamentoCentavos).toBe(2);
  });

  it('arredonda cada parte separadamente, para cima', () => {
    // material R$ 10 / 3 = 3,34 ; geral R$ 10 / 3 = 3,34 → 6,68 (e não 6,67)
    const rateio = calcularRateio({
      tipos: [DAMA],
      brincantes: brincantes('dama', 3),
      gastos: [
        { valorCentavos: 1000, categoria: 'material', tipoId: 'dama' },
        { valorCentavos: 1000, categoria: 'outras', tipoId: null },
      ],
    });
    expect(rateio.porTipo.dama.parteMaterialCentavos).toBe(334);
    expect(rateio.porTipo.dama.parteGeralCentavos).toBe(334);
    expect(rateio.porTipo.dama.calculadoCentavos).toBe(668);
    expect(rateio.sobraArredondamentoCentavos).toBe(4);
  });
});

describe('o que é despesa geral', () => {
  it('material sem tipo é despesa geral', () => {
    const rateio = calcularRateio({
      tipos: [DAMA, CAVALHEIRO],
      brincantes: [...brincantes('dama', 1), ...brincantes('cavalheiro', 1)],
      gastos: [{ valorCentavos: 1000, categoria: 'material', tipoId: null }],
    });
    expect(rateio.despesasGeraisCentavos).toBe(1000);
    expect(rateio.porTipo.cavalheiro.calculadoCentavos).toBe(500);
  });

  it('gasto que não é material entra no geral mesmo ligado a um tipo', () => {
    const rateio = calcularRateio({
      tipos: [DAMA, CAVALHEIRO],
      brincantes: [...brincantes('dama', 1), ...brincantes('cavalheiro', 1)],
      gastos: [{ valorCentavos: 1000, categoria: 'transporte', tipoId: 'dama' }],
    });
    expect(rateio.porTipo.dama.materiaisCentavos).toBe(0);
    expect(rateio.porTipo.cavalheiro.calculadoCentavos).toBe(500);
  });
});

describe('quem entra no rateio', () => {
  it('brincante inativo continua contando (o figurino dele foi feito)', () => {
    const rateio = calcularRateio({
      tipos: [DAMA],
      brincantes: [...brincantes('dama', 1), ...brincantes('dama', 1, false)],
      gastos: [{ valorCentavos: 1000, categoria: 'outras', tipoId: null }],
    });
    expect(rateio.totalBrincantes).toBe(2);
    expect(rateio.porTipo.dama.calculadoCentavos).toBe(500);
  });

  it('quem não tem figurino atribuído não entra', () => {
    const rateio = calcularRateio({
      tipos: [DAMA],
      brincantes: [...brincantes('dama', 2), ...brincantes(null, 5)],
      gastos: [{ valorCentavos: 1000, categoria: 'outras', tipoId: null }],
    });
    expect(rateio.totalBrincantes).toBe(2);
    expect(rateio.porTipo.dama.calculadoCentavos).toBe(500);
  });
});

describe('valor fixado manualmente', () => {
  it('substitui o calculado na cobrança e mostra a diferença', () => {
    const rateio = calcularRateio({
      tipos: [{ id: 'dama', valorFixadoCentavos: 20000 }],
      brincantes: brincantes('dama', 10),
      gastos: [{ valorCentavos: 170000, categoria: 'material', tipoId: 'dama' }],
    });
    expect(rateio.porTipo.dama).toMatchObject({
      calculadoCentavos: 17000,
      cobradoCentavos: 20000,
      diferencaCentavos: 3000,
    });
    expect(rateio.totalCobradoCentavos).toBe(200000);
  });

  it('a sobra de arredondamento usa o calculado, não o fixado', () => {
    const rateio = calcularRateio({
      tipos: [{ id: 'dama', valorFixadoCentavos: 5000 }],
      brincantes: brincantes('dama', 3),
      gastos: [{ valorCentavos: 10000, categoria: 'outras', tipoId: null }],
    });
    expect(rateio.sobraArredondamentoCentavos).toBe(2);
    expect(rateio.totalCobradoCentavos).toBe(15000);
  });

  it('fixar em R$ 0,00 é permitido (figurino sem cobrança)', () => {
    const rateio = calcularRateio({
      tipos: [{ id: 'dama', valorFixadoCentavos: 0 }],
      brincantes: brincantes('dama', 1),
      gastos: [{ valorCentavos: 1000, categoria: 'outras', tipoId: null }],
    });
    expect(rateio.porTipo.dama.cobradoCentavos).toBe(0);
    expect(rateio.porTipo.dama.diferencaCentavos).toBe(-1000);
  });
});

describe('gasto sem ninguém para pagar', () => {
  it('material de um tipo sem brincantes fica como não rateado', () => {
    const rateio = calcularRateio({
      tipos: [DAMA, CAVALHEIRO],
      brincantes: brincantes('cavalheiro', 2),
      gastos: [{ valorCentavos: 5000, categoria: 'material', tipoId: 'dama' }],
    });
    expect(rateio.porTipo.dama).toMatchObject({ quantidade: 0, materiaisCentavos: 5000, calculadoCentavos: 0 });
    expect(rateio.naoRateadoCentavos).toBe(5000);
    expect(rateio.totalRateadoCentavos).toBe(0);
    expect(rateio.sobraArredondamentoCentavos).toBe(0);
  });

  it('sem nenhum brincante, as despesas gerais ficam como não rateadas', () => {
    const rateio = calcularRateio({
      tipos: [DAMA],
      brincantes: [],
      gastos: [{ valorCentavos: 8000, categoria: 'combustivel', tipoId: null }],
    });
    expect(rateio.totalBrincantes).toBe(0);
    expect(rateio.parteGeralCentavos).toBe(0);
    expect(rateio.naoRateadoCentavos).toBe(8000);
  });

  it('sem gastos, tudo é zero', () => {
    const rateio = calcularRateio({ tipos: [DAMA], brincantes: brincantes('dama', 3), gastos: [] });
    expect(rateio.porTipo.dama.calculadoCentavos).toBe(0);
    expect(rateio.totalCalculadoCentavos).toBe(0);
  });
});

describe('dados inválidos', () => {
  it('recusa valor negativo ou com fração de centavo', () => {
    expect(() =>
      calcularRateio({ tipos: [DAMA], brincantes: [], gastos: [{ valorCentavos: -1, categoria: 'outras', tipoId: null }] }),
    ).toThrow('centavos inteiros');
    expect(() =>
      calcularRateio({ tipos: [DAMA], brincantes: [], gastos: [{ valorCentavos: 1.5, categoria: 'outras', tipoId: null }] }),
    ).toThrow('centavos inteiros');
    expect(() =>
      calcularRateio({ tipos: [{ id: 'dama', valorFixadoCentavos: -100 }], brincantes: [], gastos: [] }),
    ).toThrow('centavos inteiros');
  });

  it('recusa gasto ou brincante de um tipo que não existe', () => {
    expect(() =>
      calcularRateio({ tipos: [DAMA], brincantes: [], gastos: [{ valorCentavos: 1, categoria: 'material', tipoId: 'noiva' }] }),
    ).toThrow('Tipo de figurino desconhecido: noiva');
    expect(() => calcularRateio({ tipos: [DAMA], brincantes: brincantes('noiva', 1), gastos: [] })).toThrow(
      'Tipo de figurino desconhecido: noiva',
    );
  });
});

describe('valorDoBrincante', () => {
  const rateio = calcularRateio({
    tipos: [{ id: 'dama', valorFixadoCentavos: 20000 }],
    brincantes: brincantes('dama', 2),
    gastos: [],
  });

  it('é o valor cobrado do tipo dele', () => {
    expect(valorDoBrincante(rateio, 'dama')).toBe(20000);
  });

  it('sem figurino atribuído, não há valor', () => {
    expect(valorDoBrincante(rateio, null)).toBeNull();
  });

  it('tipo que não está no rateio não tem valor', () => {
    expect(valorDoBrincante(rateio, 'noiva')).toBeNull();
  });
});
