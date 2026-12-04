import { calcularSaldo, isencaoPercentualEmCentavos, lancamentosValidos } from '@/domain/saldo';
import type { Lancamento } from '@/domain/tipos';

let proximoId = 0;
function lancamento(l: Partial<Lancamento> & Pick<Lancamento, 'tipo'>): Lancamento {
  proximoId++;
  return { id: `l${proximoId}`, valorCentavos: 0, estornoDe: null, isencaoTotal: false, ...l };
}

describe('calcularSaldo', () => {
  it('sem lançamentos, deve o figurino inteiro', () => {
    expect(calcularSaldo({ debitoCentavos: 17000, lancamentos: [] })).toEqual({
      debitoCentavos: 17000,
      pagoCentavos: 0,
      abatimentosCentavos: 0,
      creditosCentavos: 0,
      restanteCentavos: 17000,
      creditoAFavorCentavos: 0,
      isento: false,
    });
  });

  it('pago é só a soma dos pagamentos; rifa e ajuda braçal são abatimentos (critério 3)', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [
        lancamento({ tipo: 'pagamento', valorCentavos: 8000 }),
        lancamento({ tipo: 'rifa', valorCentavos: 2000 }),
        lancamento({ tipo: 'ajuda_bracal', valorCentavos: 3000 }),
      ],
    });

    expect(saldo).toMatchObject({
      pagoCentavos: 8000,
      abatimentosCentavos: 5000,
      creditosCentavos: 13000,
      restanteCentavos: 4000,
      creditoAFavorCentavos: 0,
    });
  });

  it('o restante nunca fica negativo: o excedente vira crédito a favor', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [
        lancamento({ tipo: 'pagamento', valorCentavos: 15000 }),
        lancamento({ tipo: 'rifa', valorCentavos: 5000 }),
      ],
    });

    expect(saldo.restanteCentavos).toBe(0);
    expect(saldo.creditoAFavorCentavos).toBe(3000);
  });

  it('isenção parcial em R$ abate o restante', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [lancamento({ tipo: 'isencao', valorCentavos: 7000 })],
    });

    expect(saldo).toMatchObject({ abatimentosCentavos: 7000, restanteCentavos: 10000, isento: false });
  });

  it('isenção total zera o restante (critério 5)', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [
        lancamento({ tipo: 'pagamento', valorCentavos: 5000 }),
        lancamento({ tipo: 'isencao', isencaoTotal: true }),
      ],
    });

    expect(saldo).toMatchObject({
      pagoCentavos: 5000,
      abatimentosCentavos: 12000,
      restanteCentavos: 0,
      creditoAFavorCentavos: 0,
      isento: true,
    });
  });

  it('isenção total continua zerando mesmo depois de estornar um pagamento anterior', () => {
    const pagamento = lancamento({ tipo: 'pagamento', valorCentavos: 5000 });
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [
        pagamento,
        lancamento({ tipo: 'isencao', isencaoTotal: true }),
        lancamento({ tipo: 'estorno', estornoDe: pagamento.id }),
      ],
    });

    expect(saldo).toMatchObject({ pagoCentavos: 0, abatimentosCentavos: 17000, restanteCentavos: 0, isento: true });
  });

  it('isenção total não gera crédito a favor; o que já passou do débito continua a favor', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [
        lancamento({ tipo: 'pagamento', valorCentavos: 20000 }),
        lancamento({ tipo: 'isencao', isencaoTotal: true }),
      ],
    });

    expect(saldo).toMatchObject({ abatimentosCentavos: 0, restanteCentavos: 0, creditoAFavorCentavos: 3000 });
  });

  it('estornar um pagamento parcial volta ao estado anterior (critério 6)', () => {
    const primeiro = lancamento({ tipo: 'pagamento', valorCentavos: 5000 });
    const errado = lancamento({ tipo: 'pagamento', valorCentavos: 3000 });
    const antes = calcularSaldo({ debitoCentavos: 17000, lancamentos: [primeiro] });
    const depois = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [primeiro, errado, lancamento({ tipo: 'estorno', estornoDe: errado.id })],
    });

    expect(depois).toEqual(antes);
  });

  it('estornar a isenção total faz o restante voltar', () => {
    const isencao = lancamento({ tipo: 'isencao', isencaoTotal: true });
    const saldo = calcularSaldo({
      debitoCentavos: 17000,
      lancamentos: [isencao, lancamento({ tipo: 'estorno', estornoDe: isencao.id })],
    });

    expect(saldo).toMatchObject({ restanteCentavos: 17000, isento: false });
  });

  it('com débito zero (sem figurino), qualquer crédito fica a favor', () => {
    const saldo = calcularSaldo({
      debitoCentavos: 0,
      lancamentos: [lancamento({ tipo: 'rifa', valorCentavos: 1000 })],
    });

    expect(saldo).toMatchObject({ restanteCentavos: 0, creditoAFavorCentavos: 1000 });
  });

  it('recusa valores que não são centavos inteiros e não negativos', () => {
    expect(() => calcularSaldo({ debitoCentavos: -1, lancamentos: [] })).toThrow();
    expect(() => calcularSaldo({ debitoCentavos: 10.5, lancamentos: [] })).toThrow();
    expect(() =>
      calcularSaldo({ debitoCentavos: 100, lancamentos: [lancamento({ tipo: 'pagamento', valorCentavos: -5 })] }),
    ).toThrow();
  });
});

describe('lancamentosValidos', () => {
  it('tira o estornado e o próprio estorno', () => {
    const a = lancamento({ tipo: 'pagamento', valorCentavos: 100 });
    const b = lancamento({ tipo: 'rifa', valorCentavos: 200 });
    const estorno = lancamento({ tipo: 'estorno', estornoDe: a.id });

    expect(lancamentosValidos([a, b, estorno])).toEqual([b]);
  });

  it('recusa estorno de lançamento desconhecido, estorno duplicado e estorno de estorno', () => {
    const a = lancamento({ tipo: 'pagamento', valorCentavos: 100 });
    const e1 = lancamento({ tipo: 'estorno', estornoDe: a.id });

    expect(() => lancamentosValidos([lancamento({ tipo: 'estorno', estornoDe: 'nao-existe' })])).toThrow();
    expect(() => lancamentosValidos([a, e1, lancamento({ tipo: 'estorno', estornoDe: a.id })])).toThrow();
    expect(() => lancamentosValidos([a, e1, lancamento({ tipo: 'estorno', estornoDe: e1.id })])).toThrow();
    expect(() => lancamentosValidos([lancamento({ tipo: 'estorno', estornoDe: null })])).toThrow();
  });
});

describe('isencaoPercentualEmCentavos', () => {
  it('calcula sobre o valor do figurino', () => {
    expect(isencaoPercentualEmCentavos(17000, 5000)).toBe(8500); // 50,00%
    expect(isencaoPercentualEmCentavos(17000, 10000)).toBe(17000); // 100%
  });

  it('arredonda para baixo os centavos quebrados', () => {
    expect(isencaoPercentualEmCentavos(17000, 3300)).toBe(5610); // 33% de R$ 170 = R$ 56,10
    expect(isencaoPercentualEmCentavos(10000, 3333)).toBe(3333); // 33,33% de R$ 100
    expect(isencaoPercentualEmCentavos(17000, 3333)).toBe(5666); // 33,33% de R$ 170 (o mesmo caso do pgTAP)
    expect(isencaoPercentualEmCentavos(999, 5000)).toBe(499); // 50% de R$ 9,99 = 499,5 centavos → 499
  });

  it('aceita só de 0,01% a 100% (em centésimos de ponto percentual)', () => {
    expect(() => isencaoPercentualEmCentavos(17000, 0)).toThrow();
    expect(() => isencaoPercentualEmCentavos(17000, 10001)).toThrow();
    expect(() => isencaoPercentualEmCentavos(17000, 12.5)).toThrow();
  });
});
