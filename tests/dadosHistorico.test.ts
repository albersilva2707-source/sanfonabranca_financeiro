// Como o app consulta o histórico no Supabase: página, ordem e filtros.
import { buscarPaginaHistorico, TAMANHO_PAGINA_HISTORICO } from '@/data/historico';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn() } }));

/** Consulta falsa: registra cada chamada e devolve as linhas no fim (await). */
function consultaFalsa(linhas: object[] = [], erro: object | null = null) {
  const chamadas: [string, unknown[]][] = [];
  const consulta: Record<string, unknown> = {};
  for (const metodo of ['select', 'order', 'range', 'eq', 'gte']) {
    consulta[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (resolver: (r: unknown) => void) => resolver({ data: linhas, error: erro });
  jest.mocked(supabase.from).mockReturnValue(consulta as never);
  return chamadas;
}

const agora = new Date(2026, 5, 10, 15);

it('lê a view do histórico, do mais recente para o mais antigo, uma página por vez', async () => {
  const chamadas = consultaFalsa();
  await buscarPaginaHistorico({}, 2, agora);

  expect(supabase.from).toHaveBeenCalledWith('historico_lancamentos');
  expect(chamadas.filter(([m]) => m === 'order')).toEqual([
    ['order', ['criado_em', { ascending: false }]],
    // mesma ordem do índice (criado_em desc, id): o banco pagina sem ordenar tudo
    ['order', ['id', { ascending: true }]],
  ]);
  const inicio = 2 * TAMANHO_PAGINA_HISTORICO;
  expect(chamadas).toContainEqual(['range', [inicio, inicio + TAMANHO_PAGINA_HISTORICO - 1]]);
  expect(chamadas.some(([m]) => m === 'eq' || m === 'gte')).toBe(false);
});

it('aplica os filtros de pessoa, tipo e período', async () => {
  const chamadas = consultaFalsa();
  await buscarPaginaHistorico({ pessoaId: 'b1', tipo: 'pagamento', periodo: '7' }, 0, agora);

  expect(chamadas).toContainEqual(['eq', ['pessoa_id', 'b1']]);
  expect(chamadas).toContainEqual(['eq', ['tipo', 'pagamento']]);
  expect(chamadas).toContainEqual(['gte', ['criado_em', new Date(2026, 5, 4).toISOString()]]);
});

it('devolve as linhas e repassa o erro', async () => {
  consultaFalsa([{ id: 'l1' }]);
  await expect(buscarPaginaHistorico({}, 0, agora)).resolves.toEqual([{ id: 'l1' }]);

  consultaFalsa([], { code: '42501', message: 'x' });
  await expect(buscarPaginaHistorico({}, 0, agora)).rejects.toMatchObject({ code: '42501' });
});
