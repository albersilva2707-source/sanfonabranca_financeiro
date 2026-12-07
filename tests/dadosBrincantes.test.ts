// Como o app busca a lista de brincantes com saldo: página, ordem e busca por nome.
import { buscarPaginaBrincantes, TAMANHO_PAGINA_BRINCANTES } from '@/data/brincantes';
import { supabase } from '@/data/supabase';

jest.mock('@/data/supabase', () => ({ supabase: { from: jest.fn() } }));

function consultaFalsa(linhas: object[] = [], erro: object | null = null) {
  const chamadas: [string, unknown[]][] = [];
  const consulta: Record<string, unknown> = {};
  for (const metodo of ['select', 'order', 'range', 'ilike']) {
    consulta[metodo] = (...args: unknown[]) => {
      chamadas.push([metodo, args]);
      return consulta;
    };
  }
  consulta.then = (resolver: (r: unknown) => void) => resolver({ data: linhas, error: erro });
  jest.mocked(supabase.from).mockReturnValue(consulta as never);
  return chamadas;
}

it('lê os saldos em ordem de nome, uma página por vez', async () => {
  const chamadas = consultaFalsa();
  await buscarPaginaBrincantes('', 1);

  expect(supabase.from).toHaveBeenCalledWith('saldo_brincante');
  expect(chamadas.filter(([m]) => m === 'order')).toEqual([
    ['order', ['nome']],
    ['order', ['pessoa_id']],
  ]);
  expect(chamadas).toContainEqual(['range', [TAMANHO_PAGINA_BRINCANTES, 2 * TAMANHO_PAGINA_BRINCANTES - 1]]);
  expect(chamadas.some(([m]) => m === 'ilike')).toBe(false);
});

it('busca por parte do nome', async () => {
  const chamadas = consultaFalsa();
  await buscarPaginaBrincantes('  mar ', 0);

  expect(chamadas).toContainEqual(['ilike', ['nome', '%mar%']]);
});

it('repassa o erro', async () => {
  consultaFalsa([], { code: '42501' });
  await expect(buscarPaginaBrincantes('', 0)).rejects.toMatchObject({ code: '42501' });
});
