import { dividirIgualmente, faltaNaDivisao } from '@/domain/divisao';

describe('dividirIgualmente', () => {
  it('divide em partes iguais quando dá certo', () => {
    expect(dividirIgualmente(5000, 2)).toEqual([2500, 2500]);
  });

  it('o centavo que sobrar vai para o primeiro da lista (SPEC)', () => {
    expect(dividirIgualmente(5000, 3)).toEqual([1668, 1666, 1666]);
    expect(dividirIgualmente(100, 3)).toEqual([34, 33, 33]);
  });

  it('uma pessoa leva tudo', () => {
    expect(dividirIgualmente(5000, 1)).toEqual([5000]);
  });

  it('a soma é sempre o total', () => {
    for (const [total, n] of [
      [1, 1],
      [999, 7],
      [123457, 13],
    ]) {
      expect(dividirIgualmente(total, n).reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('recusa pessoas demais para o valor (cada parte tem que ser maior que zero) e quantidades inválidas', () => {
    expect(() => dividirIgualmente(2, 3)).toThrow();
    expect(() => dividirIgualmente(5000, 0)).toThrow();
    expect(() => dividirIgualmente(5000, 1.5)).toThrow();
    expect(() => dividirIgualmente(-1, 1)).toThrow();
  });
});

describe('faltaNaDivisao', () => {
  it('zero quando a soma fecha com o total (critério 4c)', () => {
    expect(faltaNaDivisao(5000, [3000, 2000])).toBe(0);
  });

  it('positivo quando falta, negativo quando passa', () => {
    expect(faltaNaDivisao(5000, [3000, 1900])).toBe(100);
    expect(faltaNaDivisao(5000, [3000, 2100])).toBe(-100);
  });

  it('recusa valores que não são centavos', () => {
    expect(() => faltaNaDivisao(5000, [2500.5, 2499.5])).toThrow();
  });
});
