import { confirmouFechamento, mensagemErroFechamento } from '@/lib/fechamento';
import { mensagemErroPapel } from '@/lib/pessoa';

describe('confirmouFechamento', () => {
  it('libera só com a palavra FECHAR', () => {
    expect(confirmouFechamento('FECHAR')).toBe(true);
  });

  it('aceita espaços nas pontas e letras minúsculas (teclado do celular)', () => {
    expect(confirmouFechamento('  fechar ')).toBe(true);
  });

  it('recusa qualquer outra coisa', () => {
    expect(confirmouFechamento('')).toBe(false);
    expect(confirmouFechamento('FECHA')).toBe(false);
    expect(confirmouFechamento('FECHAR!')).toBe(false);
    expect(confirmouFechamento('sim')).toBe(false);
  });
});

describe('mensagemErroFechamento', () => {
  it('explica cada recusa do banco', () => {
    expect(mensagemErroFechamento({ code: 'QFE04' })).toBe('O rateio já foi fechado.');
    expect(mensagemErroFechamento({ code: 'QFE05' })).toBe(
      'Ninguém tem figurino ainda. Atribua os figurinos antes de fechar.',
    );
    expect(mensagemErroFechamento({ code: '42501' })).toBe('Só gestores podem fechar o rateio.');
  });

  it('erro desconhecido vira mensagem genérica', () => {
    expect(mensagemErroFechamento({ code: 'XX000' })).toBe('Não foi possível fechar o rateio. Tente de novo.');
    expect(mensagemErroFechamento({})).toBe('Não foi possível fechar o rateio. Tente de novo.');
  });
});

it('trocar o figurino depois do fechamento tem mensagem própria', () => {
  expect(mensagemErroPapel({ code: 'QFE04' })).toBe('O rateio já foi fechado: o figurino não pode mais ser trocado.');
});
