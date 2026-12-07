import {
  esquemaRifa,
  esquemaTroca,
  esquemaVenda,
  mensagemErroEstornoVenda,
  mensagemErroRifa,
  mensagemErroVenda,
  partesIguais,
  textoTotalVenda,
  totalDaVenda,
} from '@/lib/rifa';

function erros(resultado: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return resultado.error?.issues.map((i) => [i.path.join('.'), i.message]);
}

const RIFAS = [{ id: 'r1', valorBilheteCentavos: 1000 }];
const ANA = { pessoaId: 'b1', nome: 'Ana' };
const BIA = { pessoaId: 'b2', nome: 'Bia' };
const CLARA = { pessoaId: 'b3', nome: 'Clara' };

describe('esquemaRifa', () => {
  it('nome sem espaços nas pontas e valor do bilhete em centavos', () => {
    expect(esquemaRifa.parse({ nome: '  São João ', valor: '10' })).toEqual({
      nome: 'São João',
      valorBilheteCentavos: 1000,
    });
  });

  it('nome curto e bilhete zero', () => {
    expect(erros(esquemaRifa.safeParse({ nome: 'ab', valor: '0' }))).toEqual([
      ['nome', 'Informe o nome (3 a 60 caracteres).'],
      ['valor', 'O bilhete tem que valer mais que zero.'],
    ]);
    expect(erros(esquemaRifa.safeParse({ nome: 'Rifa', valor: 'dez' }))).toEqual([
      ['valor', 'Valor inválido. Exemplo: 10 ou 2,50.'],
    ]);
  });
});

describe('esquemaVenda', () => {
  const esquema = esquemaVenda(RIFAS);

  it('sem troca: o crédito vai para quem vendeu (divisão nula, critério 4)', () => {
    expect(esquema.parse({ rifaId: 'r1', quantidade: '5', destino: 'vendedor', partes: [] })).toEqual({
      rifaId: 'r1',
      quantidade: 5,
      divisao: null,
    });
  });

  it('dividida: cada parte em centavos, somando o valor da venda (critério 4c)', () => {
    const venda = esquema.parse({
      rifaId: 'r1',
      quantidade: '5',
      destino: 'dividir',
      partes: [
        { ...BIA, valor: '30' },
        { ...CLARA, valor: '20,00' },
      ],
    });
    expect(venda.divisao).toEqual([
      { pessoaId: 'b2', valorCentavos: 3000 },
      { pessoaId: 'b3', valorCentavos: 2000 },
    ]);
  });

  it('soma de R$ 49 ou R$ 51 numa venda de R$ 50 é recusada (critério 4c)', () => {
    for (const [clara, soma] of [
      ['19', 'R$ 49,00'],
      ['21', 'R$ 51,00'],
    ]) {
      const r = esquema.safeParse({
        rifaId: 'r1',
        quantidade: '5',
        destino: 'dividir',
        partes: [
          { ...BIA, valor: '30' },
          { ...CLARA, valor: clara },
        ],
      });
      expect(erros(r)).toEqual([['partes', `A divisão soma ${soma}; tem que ser R$ 50,00.`]]);
    }
  });

  it('rifa, quantidade e destino obrigatórios', () => {
    expect(erros(esquema.safeParse({ rifaId: undefined, quantidade: '', destino: undefined, partes: [] }))).toEqual([
      ['rifaId', 'Escolha a rifa.'],
      ['quantidade', 'Informe quantos bilhetes (1 a 10.000).'],
      ['destino', 'Escolha quem recebe o crédito.'],
    ]);
    expect(erros(esquema.safeParse({ rifaId: 'r1', quantidade: '2,5', destino: 'vendedor', partes: [] }))).toEqual([
      ['quantidade', 'Informe quantos bilhetes (1 a 10.000).'],
    ]);
    expect(erros(esquema.safeParse({ rifaId: 'r1', quantidade: '10001', destino: 'vendedor', partes: [] }))).toEqual([
      ['quantidade', 'Informe quantos bilhetes (1 a 10.000).'],
    ]);
  });

  it('dividir sem ninguém, ou com parte inválida', () => {
    expect(erros(esquema.safeParse({ rifaId: 'r1', quantidade: '5', destino: 'dividir', partes: [] }))).toEqual([
      ['partes', 'Escolha pelo menos uma pessoa.'],
    ]);
    expect(
      erros(
        esquema.safeParse({
          rifaId: 'r1',
          quantidade: '5',
          destino: 'dividir',
          partes: [
            { ...BIA, valor: '50' },
            { ...CLARA, valor: '0' },
          ],
        }),
      ),
    ).toEqual([['partes', 'Confira o valor de Clara (maior que zero).']]);
  });
});

describe('esquemaTroca', () => {
  it('a nova divisão tem que fechar com o valor da venda', () => {
    expect(esquemaTroca(5000).parse({ partes: [{ ...CLARA, valor: '50' }] })).toEqual({
      divisao: [{ pessoaId: 'b3', valorCentavos: 5000 }],
    });
    expect(erros(esquemaTroca(5000).safeParse({ partes: [{ ...CLARA, valor: '40' }] }))).toEqual([
      ['partes', 'A divisão soma R$ 40,00; tem que ser R$ 50,00.'],
    ]);
  });
});

describe('partesIguais', () => {
  it('reparte o total nos campos, e o centavo que sobra fica com o primeiro', () => {
    expect(
      partesIguais(5000, [
        { ...ANA, valor: '' },
        { ...BIA, valor: '10' },
        { ...CLARA, valor: '' },
      ]),
    ).toEqual([
      { ...ANA, valor: '16,68' },
      { ...BIA, valor: '16,66' },
      { ...CLARA, valor: '16,66' },
    ]);
  });

  it('sem pessoas (ou sem valor), não muda nada', () => {
    expect(partesIguais(5000, [])).toEqual([]);
    const partes = [{ ...ANA, valor: '1' }];
    expect(partesIguais(0, partes)).toBe(partes);
  });
});

describe('textoTotalVenda', () => {
  it('mostra a conta', () => {
    expect(textoTotalVenda('5', 1000)).toBe('5 bilhetes × R$ 10,00 = R$ 50,00');
    expect(textoTotalVenda('1', 250)).toBe('1 bilhete × R$ 2,50 = R$ 2,50');
    expect(textoTotalVenda('', 1000)).toBeNull();
    expect(textoTotalVenda('abc', 1000)).toBeNull();
  });
});

describe('totalDaVenda', () => {
  it('bilhetes × valor, ou null', () => {
    expect(totalDaVenda('5', 1000)).toBe(5000);
    expect(totalDaVenda('0', 1000)).toBeNull();
  });
});

describe('mensagens de erro do banco', () => {
  it('rifa', () => {
    expect(mensagemErroRifa({ code: '23505' })).toBe('Já existe uma rifa com esse nome.');
    expect(mensagemErroRifa({ code: 'QFE13' })).toBe('Esta rifa já tem venda: o valor do bilhete não muda.');
    expect(mensagemErroRifa({ code: '42501' })).toBe('Só gestores podem alterar rifas.');
    expect(mensagemErroRifa({})).toBe('Não foi possível salvar a rifa. Tente de novo.');
  });

  it('venda e troca', () => {
    expect(mensagemErroVenda({ code: 'QFE14' })).toBe('A soma da divisão tem que ser igual ao valor da venda.');
    expect(mensagemErroVenda({ code: 'QFE15' })).toBe('Pessoa inativa não entra em venda de rifa.');
    expect(mensagemErroVenda({ code: 'QFE01' })).toBe('Esta venda foi estornada.');
    expect(mensagemErroVenda({ code: 'QFE02' })).toBe('Rifa, venda ou pessoa não encontrada.');
    expect(mensagemErroVenda({ code: '42501' })).toBe('Só gestores podem lançar vendas de rifa.');
    expect(mensagemErroVenda({ code: '22023' })).toBe('Confira a quantidade e a divisão.');
    expect(mensagemErroVenda({})).toBe('Não foi possível salvar a venda. Tente de novo.');
  });

  it('estorno da venda', () => {
    expect(mensagemErroEstornoVenda({ code: 'QFE01' })).toBe('Esta venda já foi estornada.');
    expect(mensagemErroEstornoVenda({ code: '22023' })).toBe('Informe o motivo do estorno (3 a 200 caracteres).');
    expect(mensagemErroEstornoVenda({ code: '42501' })).toBe('Só gestores podem estornar.');
    expect(mensagemErroEstornoVenda({})).toBe('Não foi possível estornar a venda. Tente de novo.');
  });
});
