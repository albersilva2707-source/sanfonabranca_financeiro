import { formatarReais, lerReais } from '@/lib/money';

describe('formatarReais', () => {
  it('formata centavos como R$ com milhar e vírgula', () => {
    expect(formatarReais(123456)).toBe('R$ 1.234,56');
  });

  it('formata zero', () => {
    expect(formatarReais(0)).toBe('R$ 0,00');
  });

  it('completa os centavos com zero à esquerda', () => {
    expect(formatarReais(5)).toBe('R$ 0,05');
    expect(formatarReais(1050)).toBe('R$ 10,50');
  });

  it('separa milhões', () => {
    expect(formatarReais(123456789)).toBe('R$ 1.234.567,89');
  });

  it('mostra valores negativos (estornos) com sinal na frente', () => {
    expect(formatarReais(-3000)).toBe('-R$ 30,00');
  });

  it('recusa valor que não é centavo inteiro', () => {
    expect(() => formatarReais(10.5)).toThrow('centavos inteiros');
    expect(() => formatarReais(Number.NaN)).toThrow('centavos inteiros');
  });
});

describe('lerReais', () => {
  it('lê valor com milhar e centavos', () => {
    expect(lerReais('1.234,56')).toBe(123456);
  });

  it('lê valor sem separador de milhar', () => {
    expect(lerReais('1234,56')).toBe(123456);
  });

  it('lê valor inteiro', () => {
    expect(lerReais('170')).toBe(17000);
    expect(lerReais('1.500')).toBe(150000);
  });

  it('lê uma casa decimal como dezenas de centavos', () => {
    expect(lerReais('10,5')).toBe(1050);
  });

  it('aceita o prefixo R$ e espaços', () => {
    expect(lerReais(' R$ 1.234,56 ')).toBe(123456);
    expect(lerReais('R$1,00')).toBe(100);
  });

  it('aceita zero', () => {
    expect(lerReais('0,00')).toBe(0);
  });

  it('recusa texto vazio', () => {
    expect(lerReais('')).toBeNull();
    expect(lerReais('   ')).toBeNull();
    expect(lerReais('R$')).toBeNull();
  });

  it('recusa valor negativo', () => {
    expect(lerReais('-10,00')).toBeNull();
  });

  it('recusa mais de 2 casas decimais', () => {
    expect(lerReais('10,555')).toBeNull();
  });

  it('recusa ponto como separador decimal, por ser ambíguo', () => {
    expect(lerReais('10.50')).toBeNull();
  });

  it('recusa separador de milhar mal posicionado', () => {
    expect(lerReais('1.23,00')).toBeNull();
    expect(lerReais('12.3456')).toBeNull();
  });

  it('recusa letras e símbolos', () => {
    expect(lerReais('dez reais')).toBeNull();
    expect(lerReais('10,5a')).toBeNull();
    expect(lerReais('1e3')).toBeNull();
  });

  it('recusa valor grande demais para guardar com precisão', () => {
    expect(lerReais('999.999.999.999.999,00')).toBeNull();
  });
});
