import {
  descreverLancamento,
  esquemaPagamento,
  mensagemErroEstornoLancamento,
  mensagemErroPagamento,
} from '@/lib/lancamento';

describe('esquemaPagamento', () => {
  it('converte o valor digitado para centavos', () => {
    expect(esquemaPagamento.parse({ valor: 'R$ 80,00' })).toEqual({ valorCentavos: 8000 });
    expect(esquemaPagamento.parse({ valor: '1.234,5' })).toEqual({ valorCentavos: 123450 });
  });

  it('recusa vazio, inválido, zero e valor alto demais', () => {
    const erro = (valor: string) => esquemaPagamento.safeParse({ valor }).error?.issues[0].message;
    expect(erro('')).toBe('Informe o valor.');
    expect(erro('abc')).toBe('Valor inválido. Exemplo: 80 ou 79,90.');
    expect(erro('0')).toBe('O valor tem que ser maior que zero.');
    expect(erro('99.999.999,00')).toBe('Valor alto demais.');
  });
});

describe('descreverLancamento', () => {
  const base = { isencaoTotal: false };

  it('dá nome a cada tipo', () => {
    expect(descreverLancamento({ ...base, tipo: 'pagamento' })).toBe('Pagamento');
    expect(descreverLancamento({ ...base, tipo: 'rifa' })).toBe('Rifa');
    expect(descreverLancamento({ ...base, tipo: 'ajuda_bracal' })).toBe('Ajuda braçal');
    expect(descreverLancamento({ ...base, tipo: 'isencao' })).toBe('Isenção parcial');
    expect(descreverLancamento({ ...base, tipo: 'isencao', isencaoTotal: true })).toBe('Isenção total');
    expect(descreverLancamento({ ...base, tipo: 'estorno' })).toBe('Estorno');
  });
});

describe('mensagens de erro', () => {
  it('pagamento', () => {
    expect(mensagemErroPagamento({ code: '42501' })).toBe('Só gestores podem lançar pagamentos.');
    expect(mensagemErroPagamento({ code: 'QFE02' })).toBe('Pessoa não encontrada.');
    expect(mensagemErroPagamento({ code: '22023' })).toBe('O valor tem que ser maior que zero.');
    expect(mensagemErroPagamento({})).toBe('Não foi possível lançar o pagamento. Tente de novo.');
  });

  it('estorno', () => {
    expect(mensagemErroEstornoLancamento({ code: 'QFE01' })).toBe('Este lançamento já foi estornado.');
    expect(mensagemErroEstornoLancamento({ code: 'QFE11' })).toBe('Um estorno não pode ser estornado.');
    expect(mensagemErroEstornoLancamento({ code: 'QFE02' })).toBe('Lançamento não encontrado.');
    expect(mensagemErroEstornoLancamento({ code: '42501' })).toBe('Só gestores podem estornar.');
    expect(mensagemErroEstornoLancamento({ code: '22023' })).toBe('Informe o motivo do estorno (3 a 200 caracteres).');
    expect(mensagemErroEstornoLancamento({})).toBe('Não foi possível estornar. Tente de novo.');
  });
});
