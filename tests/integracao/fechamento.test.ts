// Fechamento do rateio pela API (T8), contra o Supabase local.
// As regras do fechamento (valores congelados, gasto extra, sem reabrir) são
// testadas em supabase/tests/database/fechamento.test.sql, dentro de uma
// transação. Aqui o gestor fecha de verdade pela API, porque a API roda com
// proteções que o teste SQL não tem (safeupdate recusa UPDATE sem WHERE); no
// fim, o fechamento é desfeito direto no banco para não mudar os outros testes.
/// <reference types="node" />
import { execSync } from 'node:child_process';

import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

let diretoria: SupabaseClient;
let maria: SupabaseClient;
let tesoureiro: SupabaseClient;

/** Reabre o rateio e limpa os valores congelados (só para teste: os gatilhos ficam desligados nesta sessão). */
function desfazerFechamento() {
  const sql =
    'set session_replication_role = replica; ' +
    'update public.rateio set fechado_em = null, fechado_por = null where id; ' +
    'update public.pessoas set valor_figurino_centavos = null where valor_figurino_centavos is not null;';
  execSync(`docker exec supabase_db_quadrilha-financeiro psql -U postgres -v ON_ERROR_STOP=1 -c "${sql}"`, {
    stdio: 'ignore',
  });
}

beforeAll(async () => {
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
  ({ cliente: tesoureiro } = await entrar('tesoureiro@sanfona.test'));
});

it('todos veem a situação do rateio; no banco de teste ele está aberto', async () => {
  for (const cliente of [diretoria, maria]) {
    const { data, error } = await cliente.from('rateio').select('fechadoEm:fechado_em').single();
    expect(error).toBeNull();
    expect(data).toEqual({ fechadoEm: null });
  }
});

it('Diretoria (consulta) e brincante não fecham o rateio', async () => {
  for (const cliente of [diretoria, maria]) {
    const { error } = await cliente.rpc('fechar_rateio');
    expect(error?.code).toBe('42501');
  }
});

it('ninguém mexe no rateio nem no valor congelado direto pela API', async () => {
  const rateio = await diretoria.from('rateio').update({ fechado_em: new Date().toISOString() }).eq('id', true);
  expect(rateio.error?.code).toBe('42501');
  const valor = await maria.from('pessoas').update({ valor_figurino_centavos: 0 }).eq('email', 'maria@sanfona.test');
  expect(valor.error?.code).toBe('42501');
});

describe('gestor fecha pela API', () => {
  afterAll(desfazerFechamento);

  it('fecha o rateio e congela o valor de quem tem figurino', async () => {
    const { error } = await tesoureiro.rpc('fechar_rateio');
    expect(error).toBeNull();

    const rateio = await tesoureiro.from('rateio').select('fechadoEm:fechado_em').single();
    expect(rateio.data?.fechadoEm).not.toBeNull();
    const pessoa = await tesoureiro
      .from('pessoas')
      .select('valor:valor_figurino_centavos')
      .eq('email', 'maria@sanfona.test')
      .single();
    expect(pessoa.data?.valor).toBeGreaterThan(0);
  });
});
