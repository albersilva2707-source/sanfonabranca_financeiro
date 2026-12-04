import { distribuirNasParcelas, MAXIMO_PARCELAS, valoresDasParcelas } from '@/domain/parcelas';
import type { Parcela } from '@/domain/tipos';

const HOJE = '2026-07-15';

/** Parcelas mensais de mesmo valor, vencendo dia 10 a partir de agosto (todas no futuro). */
function parcelas(valores: number[], primeiroMes = 8): Parcela[] {
  return valores.map((valorCentavos, i) => ({
    id: `p${i + 1}`,
    numero: i + 1,
    vencimento: `2026-${String(primeiroMes + i).padStart(2, '0')}-10`,
    valorCentavos,
  }));
}

const resumo = (r: ReturnType<typeof distribuirNasParcelas>) =>
  r.map((p) => [p.numero, p.status, p.pagoCentavos, p.abatidoCentavos, p.restanteCentavos]);

describe('distribuirNasParcelas', () => {
  it('sem crédito, todas abertas', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000]),
      pagoCentavos: 0,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'aberta', 0, 0, 5000],
      [2, 'aberta', 0, 0, 5000],
    ]);
  });

  it('R$ 80 pagos com parcelas de R$ 50: 1ª paga, 2ª parcial com R$ 30 (critério 3)', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000, 5000]),
      pagoCentavos: 8000,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'paga', 5000, 0, 0],
      [2, 'parcial', 3000, 0, 2000],
      [3, 'aberta', 0, 0, 5000],
    ]);
  });

  it('abatimentos (rifa, ajuda braçal, isenção) quitam a partir das parcelas finais', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000, 5000]),
      pagoCentavos: 0,
      abatimentosCentavos: 6000,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'aberta', 0, 0, 5000],
      [2, 'parcial', 0, 1000, 4000],
      [3, 'paga', 0, 5000, 0],
    ]);
  });

  it('pagamento e abatimento se encontram na mesma parcela', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000, 5000]),
      pagoCentavos: 8000,
      abatimentosCentavos: 6000,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'paga', 5000, 0, 0],
      [2, 'parcial', 3000, 1000, 1000],
      [3, 'paga', 0, 5000, 0],
    ]);
  });

  it('isenção total quita todas as parcelas abertas por abatimento (critério 5)', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000, 7000]),
      pagoCentavos: 5000,
      abatimentosCentavos: 12000,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'paga', 5000, 0, 0],
      [2, 'paga', 0, 5000, 0],
      [3, 'paga', 0, 7000, 0],
    ]);
  });

  it('crédito maior que o parcelamento quita tudo; o pagamento tem a preferência nas parcelas', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000]),
      pagoCentavos: 8000,
      abatimentosCentavos: 5000,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'paga', 5000, 0, 0],
      [2, 'paga', 3000, 2000, 0],
    ]);
  });

  it('vencida e não quitada fica atrasada, mesmo com pagamento parcial', () => {
    const r = distribuirNasParcelas({
      parcelas: parcelas([5000, 5000, 5000], 6), // vencem 10/06, 10/07 e 10/08
      pagoCentavos: 7000,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(resumo(r)).toEqual([
      [1, 'paga', 5000, 0, 0],
      [2, 'atrasada', 2000, 0, 3000],
      [3, 'aberta', 0, 0, 5000],
    ]);
  });

  it('no dia do vencimento ainda não está atrasada', () => {
    const [p] = distribuirNasParcelas({
      parcelas: [{ id: 'p1', numero: 1, vencimento: HOJE, valorCentavos: 5000 }],
      pagoCentavos: 0,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(p.status).toBe('aberta');
  });

  it('ordena pelo vencimento, não pela ordem recebida (vencimentos podem ser editados)', () => {
    const r = distribuirNasParcelas({
      parcelas: [
        { id: 'b', numero: 2, vencimento: '2026-09-10', valorCentavos: 5000 },
        { id: 'a', numero: 1, vencimento: '2026-08-10', valorCentavos: 5000 },
      ],
      pagoCentavos: 5000,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(r.map((p) => [p.id, p.status])).toEqual([
      ['a', 'paga'],
      ['b', 'aberta'],
    ]);
  });

  it('com o mesmo vencimento, desempata pelo número', () => {
    const r = distribuirNasParcelas({
      parcelas: [
        { id: 'b', numero: 2, vencimento: '2026-08-10', valorCentavos: 5000 },
        { id: 'a', numero: 1, vencimento: '2026-08-10', valorCentavos: 5000 },
      ],
      pagoCentavos: 5000,
      abatimentosCentavos: 0,
      hoje: HOJE,
    });

    expect(r.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('sem parcelas (ainda não parcelou), devolve lista vazia', () => {
    expect(distribuirNasParcelas({ parcelas: [], pagoCentavos: 5000, abatimentosCentavos: 0, hoje: HOJE })).toEqual([]);
  });

  it('recusa valores inválidos e datas fora do formato aaaa-mm-dd', () => {
    expect(() =>
      distribuirNasParcelas({ parcelas: parcelas([0]), pagoCentavos: 0, abatimentosCentavos: 0, hoje: HOJE }),
    ).toThrow();
    expect(() =>
      distribuirNasParcelas({ parcelas: parcelas([5000]), pagoCentavos: -1, abatimentosCentavos: 0, hoje: HOJE }),
    ).toThrow();
    expect(() =>
      distribuirNasParcelas({
        parcelas: parcelas([5000]),
        pagoCentavos: 0,
        abatimentosCentavos: 0,
        hoje: '15/07/2026',
      }),
    ).toThrow();
  });
});

describe('valoresDasParcelas (igual ao gerar_parcelas do banco)', () => {
  it('R$ 170 em 3 soma exatamente R$ 170; o centavo de ajuste fica na última', () => {
    expect(valoresDasParcelas(17000, 3)).toEqual([5666, 5666, 5668]);
  });

  it('divisão exata e parcela única', () => {
    expect(valoresDasParcelas(15000, 3)).toEqual([5000, 5000, 5000]);
    expect(valoresDasParcelas(17000, 1)).toEqual([17000]);
  });

  it('recusa quantidade fora de 1 a 12 ou maior que o valor em centavos', () => {
    expect(() => valoresDasParcelas(17000, 0)).toThrow();
    expect(MAXIMO_PARCELAS).toBe(12);
    expect(() => valoresDasParcelas(17000, 13)).toThrow();
    expect(() => valoresDasParcelas(17000, 2.5)).toThrow();
    expect(() => valoresDasParcelas(2, 3)).toThrow();
  });
});
