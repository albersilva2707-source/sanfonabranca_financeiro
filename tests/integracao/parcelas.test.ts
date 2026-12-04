// Parcelamento pela API (T11), contra o Supabase local.
// O banco de teste fica com o rateio aberto (fechar é irreversível); a geração das
// parcelas em si é testada em supabase/tests/database/parcelas.test.sql.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

const MARIA = '10000000-0000-4000-8000-000000000004';

let gestor: SupabaseClient;
let diretoria: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

it('com o rateio aberto, nem o gestor parcela', async () => {
  const { error } = await gestor.rpc('gerar_parcelas', {
    p_pessoa: MARIA,
    p_quantidade: 3,
    p_primeiro_vencimento: '2026-08-10',
  });
  expect(error?.code).toBe('QFE06');
});

it('Diretoria (consulta) e brincante não parcelam', async () => {
  for (const cliente of [diretoria, maria]) {
    const { error } = await cliente.rpc('gerar_parcelas', {
      p_pessoa: MARIA,
      p_quantidade: 3,
      p_primeiro_vencimento: '2026-08-10',
    });
    expect(error?.code).toBe('42501');
  }
});

it('a tabela é legível pela API com os nomes que o app usa, e ninguém insere direto', async () => {
  const leitura = await diretoria
    .from('parcelas')
    .select('id, numero, vencimento, valorCentavos:valor_centavos, pessoaId:pessoa_id');
  expect(leitura.error).toBeNull();
  expect(leitura.data).toEqual([]);

  const insercao = await gestor
    .from('parcelas')
    .insert({ pessoa_id: MARIA, numero: 1, vencimento: '2026-08-10', valor_centavos: 100 });
  expect(insercao.error?.code).toBe('42501');
});
