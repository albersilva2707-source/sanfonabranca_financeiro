import {
  esquemaParcelamento,
  esquemaVencimento,
  hojeIso,
  mensagemErroParcelamento,
  mensagemErroVencimento,
  ROTULO_STATUS,
  textoPrevia,
} from '@/lib/parcela';

describe('esquemaParcelamento', () => {
  it('converte a quantidade e a data para o banco', () => {
    expect(esquemaParcelamento.parse({ quantidade: ' 3 ', primeiroVencimento: '10/08/2026' })).toEqual({
      quantidade: 3,
      primeiroVencimento: '2026-08-10',
    });
  });

  it('aceita só de 1 a 12 parcelas, em número inteiro', () => {
    for (const quantidade of ['', '0', '13', '2,5', 'três']) {
      const r = esquemaParcelamento.safeParse({ quantidade, primeiroVencimento: '10/08/2026' });
      expect(r.success).toBe(false);
      expect(r.error?.issues[0].message).toBe('Escolha de 1 a 12 parcelas.');
    }
  });

  it('recusa data inexistente ou fora do formato', () => {
    const r = esquemaParcelamento.safeParse({ quantidade: '3', primeiroVencimento: '31/02/2026' });
    expect(r.error?.issues[0].message).toBe('Data inválida. Use dd/mm/aaaa.');
  });

  it('mostra os erros dos dois campos de uma vez', () => {
    const r = esquemaParcelamento.safeParse({ quantidade: '', primeiroVencimento: '' });
    expect(r.error?.issues.map((i) => i.path[0])).toEqual(['quantidade', 'primeiroVencimento']);
  });
});

describe('esquemaVencimento', () => {
  it('converte dd/mm/aaaa para o banco', () => {
    expect(esquemaVencimento.parse({ vencimento: '05/03/2026' })).toEqual({ vencimento: '2026-03-05' });
  });

  it('recusa data inválida', () => {
    expect(esquemaVencimento.safeParse({ vencimento: '5/13/2026' }).success).toBe(false);
  });
});

describe('textoPrevia', () => {
  it('mostra o centavo de ajuste na última', () => {
    expect(textoPrevia(17000, '3')).toBe('2 × R$ 56,66 + 1 × R$ 56,68');
  });

  it('divisão exata e parcela única', () => {
    expect(textoPrevia(15000, '3')).toBe('3 × R$ 50,00');
    expect(textoPrevia(17000, '1')).toBe('1 × R$ 170,00');
  });

  it('nada enquanto a quantidade for inválida', () => {
    expect(textoPrevia(17000, '')).toBeNull();
    expect(textoPrevia(17000, '13')).toBeNull();
    expect(textoPrevia(2, '3')).toBeNull();
  });
});

describe('mensagens de erro', () => {
  it('explicam cada recusa do parcelamento', () => {
    expect(mensagemErroParcelamento({ code: 'QFE06' })).toBe('O rateio ainda está aberto: feche antes de parcelar.');
    expect(mensagemErroParcelamento({ code: 'QFE07' })).toBe('Esta pessoa já foi parcelada.');
    expect(mensagemErroParcelamento({ code: 'QFE08' })).toBe('Esta pessoa não tem figurino no rateio fechado.');
    expect(mensagemErroParcelamento({ code: '42501' })).toBe('Só gestores podem parcelar.');
    expect(mensagemErroParcelamento({ code: '22023' })).toBe('Confira a quantidade de parcelas e o vencimento.');
    expect(mensagemErroParcelamento({})).toBe('Não foi possível parcelar. Tente de novo.');
  });

  it('explicam a recusa do vencimento', () => {
    expect(mensagemErroVencimento({ code: '42501' })).toBe('Só gestores podem mudar o vencimento.');
    expect(mensagemErroVencimento({ code: 'x' })).toBe('Não foi possível mudar o vencimento. Tente de novo.');
  });
});

it('cada status tem um rótulo em texto (não só cor)', () => {
  expect(ROTULO_STATUS).toEqual({ aberta: 'Aberta', parcial: 'Parcial', paga: 'Paga', atrasada: 'ATRASADA' });
});

it('hojeIso usa a data do celular (fuso local), não a de UTC', () => {
  // 23h do dia 31/07 no fuso local continua sendo 31/07
  expect(hojeIso(new Date(2026, 6, 31, 23, 30))).toBe('2026-07-31');
  expect(hojeIso(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
});
