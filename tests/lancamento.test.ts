import {
  descreverLancamento,
  esquemaAjudaBracal,
  esquemaIsencao,
  esquemaPagamento,
  formatarPercentual,
  lerPercentual,
  mensagemErroAjudaBracal,
  mensagemErroEstornoLancamento,
  mensagemErroIsencao,
  mensagemErroPagamento,
  textoPreviaPercentual,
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

describe('esquemaAjudaBracal', () => {
  it('limpa a descrição e converte o valor', () => {
    expect(esquemaAjudaBracal.parse({ descricao: '  Costura das saias ', valor: '30' })).toEqual({
      descricao: 'Costura das saias',
      valorCentavos: 3000,
    });
  });

  it('mostra os erros dos dois campos de uma vez', () => {
    const r = esquemaAjudaBracal.safeParse({ descricao: 'ab', valor: '' });
    expect(r.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['descricao', 'Descreva o trabalho (pelo menos 3 letras).'],
      ['valor', 'Informe o valor.'],
    ]);
  });
});

describe('lerPercentual', () => {
  it('lê até duas casas, em centésimos de ponto', () => {
    expect(lerPercentual('50')).toBe(5000);
    expect(lerPercentual(' 33,33 % ')).toBe(3333);
    expect(lerPercentual('12,5')).toBe(1250);
    expect(lerPercentual('100')).toBe(10000);
    expect(lerPercentual('0,01')).toBe(1);
  });

  it('recusa zero, mais de 100%, três casas e texto', () => {
    for (const t of ['', '0', '100,01', '101', '33,333', 'metade', '-5']) expect(lerPercentual(t)).toBeNull();
  });
});

it('formatarPercentual mostra só as casas necessárias', () => {
  expect(formatarPercentual(5000)).toBe('50%');
  expect(formatarPercentual(3333)).toBe('33,33%');
  expect(formatarPercentual(1250)).toBe('12,5%');
});

describe('esquemaIsencao', () => {
  it('total: só o motivo', () => {
    expect(esquemaIsencao.parse({ modo: 'total', valor: '', percentual: '', motivo: ' Família ' })).toEqual({
      modo: 'total',
      motivo: 'Família',
    });
  });

  it('em R$ e em %', () => {
    expect(esquemaIsencao.parse({ modo: 'valor', valor: '20', percentual: '', motivo: 'Desconto' })).toEqual({
      modo: 'valor',
      valorCentavos: 2000,
      motivo: 'Desconto',
    });
    expect(esquemaIsencao.parse({ modo: 'percentual', valor: '', percentual: '33,33', motivo: 'Bolsa' })).toEqual({
      modo: 'percentual',
      percentualCentesimos: 3333,
      motivo: 'Bolsa',
    });
  });

  it('sem motivo não salva (critério 5); sem modo, pede o modo', () => {
    const r = esquemaIsencao.safeParse({ modo: undefined, valor: '', percentual: '', motivo: ' ' });
    expect(r.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ['modo', 'Escolha o tipo de isenção.'],
      ['motivo', 'Informe o motivo (pelo menos 3 letras).'],
    ]);
  });

  it('pede o valor ou o percentual do modo escolhido', () => {
    expect(
      esquemaIsencao.safeParse({ modo: 'valor', valor: '0', percentual: '', motivo: 'Desconto' }).error?.issues[0]
        .message,
    ).toBe('O valor tem que ser maior que zero.');
    expect(
      esquemaIsencao.safeParse({ modo: 'percentual', valor: '', percentual: '150', motivo: 'Bolsa' }).error?.issues[0]
        .message,
    ).toBe('Percentual de 0,01 a 100, com até 2 casas. Exemplo: 50 ou 33,33.');
  });
});

it('textoPreviaPercentual converte em R$ sobre o valor do figurino, para baixo', () => {
  expect(textoPreviaPercentual(17000, '33,33')).toBe('33,33% de R$ 170,00 = R$ 56,66');
  expect(textoPreviaPercentual(17000, '')).toBeNull();
});

describe('mensagens de erro de abatimentos', () => {
  it('ajuda braçal', () => {
    expect(mensagemErroAjudaBracal({ code: '42501' })).toBe('Só gestores podem lançar ajuda braçal.');
    expect(mensagemErroAjudaBracal({ code: 'QFE02' })).toBe('Pessoa não encontrada.');
    expect(mensagemErroAjudaBracal({ code: '22023' })).toBe('Confira a descrição e o valor.');
    expect(mensagemErroAjudaBracal({})).toBe('Não foi possível lançar a ajuda braçal. Tente de novo.');
  });

  it('isenção', () => {
    expect(mensagemErroIsencao({ code: 'QFE12' })).toBe('Esta pessoa já tem isenção total.');
    expect(mensagemErroIsencao({ code: 'QFE06' })).toBe('Isenção em % só depois do fechamento do rateio.');
    expect(mensagemErroIsencao({ code: 'QFE08' })).toBe('Esta pessoa não tem figurino no rateio fechado.');
    expect(mensagemErroIsencao({ code: 'QFE02' })).toBe('Pessoa não encontrada.');
    expect(mensagemErroIsencao({ code: '42501' })).toBe('Só gestores podem lançar isenção.');
    expect(mensagemErroIsencao({ code: '22023' })).toBe('Confira o motivo e o valor da isenção.');
    expect(mensagemErroIsencao({})).toBe('Não foi possível lançar a isenção. Tente de novo.');
  });
});
