// Regras de tela do histórico: período, tipos do filtro e os textos de vínculo.
import { inicioDoPeriodo, PERIODOS, textoRifa, textoVinculo, TIPOS_FILTRO } from '@/lib/historico';

// datas no fuso de quem roda o teste (como o celular): construídas com new Date(ano, mês, dia)
const local = (ano: number, mes: number, dia: number, hora = 0) => new Date(ano, mes - 1, dia, hora);

describe('inicioDoPeriodo', () => {
  it('"7 dias" começa à meia-noite de 6 dias atrás (hoje conta)', () => {
    expect(new Date(inicioDoPeriodo('7', local(2026, 6, 10, 15)))).toEqual(local(2026, 6, 4));
  });

  it('atravessa o mês', () => {
    expect(new Date(inicioDoPeriodo('30', local(2026, 3, 5, 9)))).toEqual(local(2026, 2, 4));
  });

  it('as opções são 7, 30 e 90 dias', () => {
    expect(PERIODOS.map((p) => p.valor)).toEqual(['7', '30', '90']);
  });
});

describe('TIPOS_FILTRO', () => {
  it('todos os tipos do livro-caixa, com nome em português', () => {
    expect(TIPOS_FILTRO).toEqual([
      { valor: 'pagamento', titulo: 'Pagamento' },
      { valor: 'rifa', titulo: 'Rifa' },
      { valor: 'ajuda_bracal', titulo: 'Ajuda braçal' },
      { valor: 'isencao', titulo: 'Isenção' },
      { valor: 'estorno', titulo: 'Estorno' },
    ]);
  });
});

const BASE = {
  estornoDe: null,
  originalTipo: null,
  originalIsencaoTotal: null,
  originalValorCentavos: null,
  originalCriadoEm: null,
  estornoId: null,
  estornadoEm: null,
  estornadoPorNome: null,
  motivoEstorno: null,
};

describe('textoVinculo', () => {
  it('o estorno diz o que estornou', () => {
    expect(
      textoVinculo({
        ...BASE,
        estornoDe: 'l1',
        originalTipo: 'pagamento',
        originalIsencaoTotal: false,
        originalValorCentavos: 3000,
        originalCriadoEm: local(2026, 6, 5, 10).toISOString(),
      }),
    ).toBe('Estorna: Pagamento de R$ 30,00, lançado em 05/06/2026');
  });

  it('o estorno de uma isenção total diz "Isenção total"', () => {
    expect(
      textoVinculo({
        ...BASE,
        estornoDe: 'l1',
        originalTipo: 'isencao',
        originalIsencaoTotal: true,
        originalValorCentavos: 0,
        originalCriadoEm: local(2026, 6, 5).toISOString(),
      }),
    ).toBe('Estorna: Isenção total, lançada em 05/06/2026');
  });

  it('o original estornado diz quando, por quem e por quê', () => {
    expect(
      textoVinculo({
        ...BASE,
        estornoId: 'e1',
        estornadoEm: local(2026, 6, 6, 18).toISOString(),
        estornadoPorNome: 'Tesoureiro',
        motivoEstorno: 'Valor errado',
      }),
    ).toBe('Estornado em 06/06/2026 por Tesoureiro. Motivo: Valor errado');
  });

  it('sem o nome de quem estornou, omite o "por"', () => {
    expect(
      textoVinculo({
        ...BASE,
        estornoId: 'e1',
        estornadoEm: local(2026, 6, 6).toISOString(),
        motivoEstorno: 'Valor errado',
      }),
    ).toBe('Estornado em 06/06/2026. Motivo: Valor errado');
  });

  it('sem estorno, não há vínculo', () => {
    expect(textoVinculo(BASE)).toBeNull();
  });
});

describe('textoRifa', () => {
  it('rifa e quem vendeu', () => {
    expect(textoRifa({ rifaNome: 'Rifa do São João', vendedorNome: 'Maria' })).toBe(
      'Rifa do São João · vendida por Maria',
    );
  });

  it('sem poder ver quem vendeu, só a rifa', () => {
    expect(textoRifa({ rifaNome: 'Rifa do São João', vendedorNome: null })).toBe('Rifa do São João');
  });

  it('fora de rifa, nada', () => {
    expect(textoRifa({ rifaNome: null, vendedorNome: null })).toBeNull();
  });
});
