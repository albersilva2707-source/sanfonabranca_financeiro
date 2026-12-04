import { contarBrincantes, esquemaTipo, mensagemErroTipo, textoValorTipo, valorParaCampo } from '@/lib/tipo';

describe('esquemaTipo', () => {
  it('limpa o nome e converte o valor fixado para centavos', () => {
    expect(esquemaTipo.parse({ nome: '  Dama ', valorFixado: ' R$ 1.200,5 ' })).toEqual({
      nome: 'Dama',
      valorFixadoCentavos: 120050,
    });
  });

  it('valor fixado em branco quer dizer "usar o calculado"', () => {
    expect(esquemaTipo.parse({ nome: 'Dama', valorFixado: '  ' })).toEqual({
      nome: 'Dama',
      valorFixadoCentavos: null,
    });
  });

  it('aceita fixar em R$ 0,00', () => {
    expect(esquemaTipo.parse({ nome: 'Dama', valorFixado: '0' }).valorFixadoCentavos).toBe(0);
  });

  it('exige nome', () => {
    const r = esquemaTipo.safeParse({ nome: '  ', valorFixado: '' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['nome'], message: 'Informe o nome.' });
  });

  it('limita o nome a 60 caracteres', () => {
    const r = esquemaTipo.safeParse({ nome: 'a'.repeat(61), valorFixado: '' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['nome'], message: 'Use até 60 caracteres.' });
  });

  it('recusa valor que não é dinheiro', () => {
    for (const valorFixado of ['abc', '-10', '10.50', '1,234']) {
      const r = esquemaTipo.safeParse({ nome: 'Dama', valorFixado });
      expect(r.error?.issues[0]).toMatchObject({
        path: ['valorFixado'],
        message: 'Valor inválido. Exemplo: 200 ou 199,90.',
      });
    }
  });

  it('recusa valor acima do que o banco guarda', () => {
    const r = esquemaTipo.safeParse({ nome: 'Dama', valorFixado: '21474836,48' });
    expect(r.error?.issues[0]).toMatchObject({ path: ['valorFixado'], message: 'Valor alto demais.' });
    expect(esquemaTipo.parse({ nome: 'Dama', valorFixado: '21474836,47' }).valorFixadoCentavos).toBe(2147483647);
  });
});

describe('valorParaCampo', () => {
  it('mostra o valor fixado como se digita', () => {
    expect(valorParaCampo(120050)).toBe('1.200,50');
    expect(valorParaCampo(0)).toBe('0,00');
  });

  it('sem valor fixado, campo vazio', () => {
    expect(valorParaCampo(null)).toBe('');
  });

  it('o texto do campo volta ao mesmo valor', () => {
    expect(esquemaTipo.parse({ nome: 'X', valorFixado: valorParaCampo(987654) }).valorFixadoCentavos).toBe(987654);
  });
});

describe('textoValorTipo', () => {
  it('diz quando o valor foi fixado', () => {
    expect(textoValorTipo(20000)).toBe('Valor fixado: R$ 200,00');
  });

  it('diz quando vale o calculado', () => {
    expect(textoValorTipo(null)).toBe('Valor calculado pelo rateio');
  });
});

describe('mensagemErroTipo', () => {
  it('explica nome repetido', () => {
    expect(mensagemErroTipo({ code: '23505' })).toBe('Já existe um tipo com este nome.');
  });

  it('explica falta de permissão', () => {
    expect(mensagemErroTipo({ code: '42501' })).toBe('Só gestores podem alterar tipos de figurino.');
  });

  it('explica que o valor não muda depois do fechamento', () => {
    expect(mensagemErroTipo({ code: 'QFE04' })).toBe(
      'O rateio já foi fechado: o valor do figurino não muda mais. O nome ainda pode ser trocado.',
    );
  });

  it('tem uma mensagem genérica para o resto', () => {
    expect(mensagemErroTipo({ code: 'PGRST000' })).toBe('Não foi possível salvar o tipo. Tente de novo.');
  });
});

describe('contarBrincantes', () => {
  it('usa singular e plural', () => {
    expect(contarBrincantes(0)).toBe('0 brincantes');
    expect(contarBrincantes(1)).toBe('1 brincante');
    expect(contarBrincantes(40)).toBe('40 brincantes');
  });
});
