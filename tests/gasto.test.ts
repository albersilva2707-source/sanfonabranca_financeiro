import {
  CATEGORIAS,
  esquemaEstorno,
  esquemaGasto,
  formatarData,
  formatarDataLocal,
  formatarQuantidade,
  hojeNoCampo,
  lerData,
  lerQuantidade,
  mensagemErroEstorno,
  mensagemErroGasto,
  ROTULO_CATEGORIA,
  totalPorQuantidade,
} from '@/lib/gasto';

const BASE = {
  descricao: 'Cetim',
  categoria: 'material',
  valor: '150',
  data: '02/05/2026',
  tipoId: '',
  quantidade: '',
  valorUnitario: '',
} as const;

function erroDe(campos: Partial<Record<keyof typeof BASE, string>>) {
  const r = esquemaGasto.safeParse({ ...BASE, ...campos });
  return r.error?.issues[0];
}

describe('categorias', () => {
  it('são as 5 da spec, com nomes como a quadrilha fala', () => {
    expect(CATEGORIAS).toEqual(['material', 'transporte', 'combustivel', 'alimentacao', 'outras']);
    expect(ROTULO_CATEGORIA).toEqual({
      material: 'Material',
      transporte: 'Transporte',
      combustivel: 'Combustível',
      alimentacao: 'Alimentação',
      outras: 'Outras despesas',
    });
  });
});

describe('lerData / formatarData', () => {
  it('lê dd/mm/aaaa e devolve a data do banco', () => {
    expect(lerData(' 02/05/2026 ')).toBe('2026-05-02');
    expect(lerData('2/5/2026')).toBe('2026-05-02');
  });

  it('recusa data que não existe ou fora do formato', () => {
    for (const texto of ['31/02/2026', '00/01/2026', '12/13/2026', '2026-05-02', '', '1/1/26']) {
      expect(lerData(texto)).toBeNull();
    }
  });

  it('aceita 29/02 só em ano bissexto', () => {
    expect(lerData('29/02/2028')).toBe('2028-02-29');
    expect(lerData('29/02/2026')).toBeNull();
  });

  it('mostra a data do banco como dd/mm/aaaa', () => {
    expect(formatarData('2026-05-02')).toBe('02/05/2026');
  });

  it('hoje no campo usa a data local', () => {
    expect(hojeNoCampo(new Date(2026, 0, 9, 23, 30))).toBe('09/01/2026');
  });
});

describe('lerQuantidade', () => {
  it('lê inteiro ou com vírgula, até 3 casas, em milésimos', () => {
    expect(lerQuantidade('3')).toBe(3000);
    expect(lerQuantidade(' 2,5 ')).toBe(2500);
    expect(lerQuantidade('1,005')).toBe(1005);
  });

  it('recusa zero, negativo, ponto e mais de 3 casas', () => {
    for (const texto of ['0', '0,000', '-1', '2.5', '1,0005', 'abc', '']) {
      expect(lerQuantidade(texto)).toBeNull();
    }
  });
});

describe('totalPorQuantidade', () => {
  it('multiplica e arredonda o centavo como o banco (meio para cima)', () => {
    expect(totalPorQuantidade(2500, 333)).toBe(833); // 2,5 × R$ 3,33 = 8,325 → 8,33
    expect(totalPorQuantidade(1005, 100)).toBe(101); // 1,005 × R$ 1,00 = 1,005 → 1,01 (float daria 1,00)
    expect(totalPorQuantidade(3000, 1250)).toBe(3750);
  });
});

describe('esquemaGasto', () => {
  it('converte o formulário para o que vai ao banco', () => {
    expect(
      esquemaGasto.parse({ ...BASE, descricao: ' Cetim azul ', valor: 'R$ 1.500,00', tipoId: 't1' }),
    ).toEqual({
      descricao: 'Cetim azul',
      categoria: 'material',
      valorCentavos: 150000,
      data: '2026-05-02',
      tipoFigurinoId: 't1',
      quantidade: null,
      valorUnitarioCentavos: null,
    });
  });

  it('sem tipo, vai sem tipo (despesa geral)', () => {
    expect(esquemaGasto.parse({ ...BASE, categoria: 'combustivel' }).tipoFigurinoId).toBeNull();
  });

  it('com quantidade e valor unitário, calcula o total se ele ficar em branco', () => {
    expect(esquemaGasto.parse({ ...BASE, valor: '', quantidade: '2,5', valorUnitario: '3,33' })).toMatchObject({
      valorCentavos: 833,
      quantidade: 2.5,
      valorUnitarioCentavos: 333,
    });
  });

  it('com quantidade, o total digitado tem que bater', () => {
    expect(erroDe({ valor: '10', quantidade: '3', valorUnitario: '3' })).toMatchObject({
      path: ['valor'],
      message: 'O total não bate com quantidade × valor unitário (R$ 9,00).',
    });
    expect(esquemaGasto.parse({ ...BASE, valor: '9', quantidade: '3', valorUnitario: '3' }).valorCentavos).toBe(900);
  });

  it('quantidade e valor unitário andam juntos', () => {
    expect(erroDe({ quantidade: '3' })).toMatchObject({ path: ['valorUnitario'], message: 'Informe também o valor unitário.' });
    expect(erroDe({ valorUnitario: '3' })).toMatchObject({ path: ['quantidade'], message: 'Informe também a quantidade.' });
  });

  it('explica cada campo errado', () => {
    expect(erroDe({ descricao: ' ' })).toMatchObject({ path: ['descricao'], message: 'Informe a descrição.' });
    expect(erroDe({ descricao: 'a'.repeat(201) })).toMatchObject({ path: ['descricao'], message: 'Use até 200 caracteres.' });
    expect(erroDe({ categoria: 'roupa' })).toMatchObject({ path: ['categoria'], message: 'Escolha a categoria.' });
    expect(erroDe({ valor: '' })).toMatchObject({ path: ['valor'], message: 'Informe o valor.' });
    expect(erroDe({ valor: '10.50' })).toMatchObject({ path: ['valor'], message: 'Valor inválido. Exemplo: 200 ou 199,90.' });
    expect(erroDe({ valor: '0' })).toMatchObject({ path: ['valor'], message: 'O valor tem que ser maior que zero.' });
    expect(erroDe({ valor: '21474836,48' })).toMatchObject({ path: ['valor'], message: 'Valor alto demais.' });
    expect(erroDe({ data: '31/02/2026' })).toMatchObject({ path: ['data'], message: 'Data inválida. Use dd/mm/aaaa.' });
    expect(erroDe({ quantidade: '0', valorUnitario: '1' })).toMatchObject({ path: ['quantidade'], message: 'Quantidade inválida.' });
    expect(erroDe({ quantidade: '1', valorUnitario: 'x' })).toMatchObject({
      path: ['valorUnitario'],
      message: 'Valor inválido. Exemplo: 200 ou 199,90.',
    });
  });

  it('mostra os erros de todos os campos de uma vez', () => {
    const r = esquemaGasto.safeParse({ ...BASE, descricao: '', categoria: undefined, valor: '', data: 'ontem' });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(['descricao', 'categoria', 'data', 'valor']);
  });

  it('quantidade errada com total em branco: só aponta a quantidade', () => {
    const r = esquemaGasto.safeParse({ ...BASE, valor: '', quantidade: 'x', valorUnitario: '3' });
    expect(r.error?.issues).toEqual([expect.objectContaining({ path: ['quantidade'], message: 'Quantidade inválida.' })]);
  });

  it('total calculado acima do limite do banco é recusado', () => {
    expect(erroDe({ valor: '', quantidade: '1000', valorUnitario: '30000' })).toMatchObject({
      path: ['valor'],
      message: 'Valor alto demais.',
    });
  });
});

describe('mensagemErroGasto', () => {
  it('explica falta de permissão e tipo que sumiu', () => {
    expect(mensagemErroGasto({ code: '42501' })).toBe('Só gestores podem lançar gastos.');
    expect(mensagemErroGasto({ code: '23503' })).toBe('O tipo de figurino escolhido não existe mais.');
  });

  it('tem uma mensagem genérica para o resto', () => {
    expect(mensagemErroGasto({ code: '22003' })).toBe('Não foi possível lançar o gasto. Tente de novo.');
  });
});
describe('esquemaEstorno', () => {
  it('limpa o motivo', () => {
    expect(esquemaEstorno.parse({ motivo: '  Valor errado ' })).toEqual({ motivo: 'Valor errado' });
  });

  it('exige um motivo de verdade, de até 200 caracteres', () => {
    expect(esquemaEstorno.safeParse({ motivo: ' ok ' }).error?.issues[0].message).toBe(
      'Informe o motivo (pelo menos 3 letras).',
    );
    expect(esquemaEstorno.safeParse({ motivo: 'a'.repeat(201) }).error?.issues[0].message).toBe('Use até 200 caracteres.');
  });
});

describe('mensagemErroEstorno', () => {
  it('traduz os erros do banco', () => {
    expect(mensagemErroEstorno({ code: 'QFE01' })).toBe('Este gasto já foi estornado.');
    expect(mensagemErroEstorno({ code: 'QFE02' })).toBe('Gasto não encontrado.');
    expect(mensagemErroEstorno({ code: '42501' })).toBe('Só gestores podem estornar gastos.');
    expect(mensagemErroEstorno({ code: '22023' })).toBe('Informe o motivo do estorno (3 a 200 caracteres).');
  });

  it('tem uma mensagem genérica para o resto', () => {
    expect(mensagemErroEstorno({ code: 'PGRST000' })).toBe('Não foi possível estornar. Tente de novo.');
  });
});
describe('formatarQuantidade / formatarDataLocal', () => {
  it('mostra a quantidade como se digita, sem zeros sobrando', () => {
    expect(formatarQuantidade(2.5)).toBe('2,5');
    expect(formatarQuantidade(30)).toBe('30');
    expect(formatarQuantidade(1.005)).toBe('1,005');
  });

  it('mostra um instante como a data do celular', () => {
    expect(formatarDataLocal(new Date(2026, 4, 3, 23, 59))).toBe('03/05/2026');
  });
});