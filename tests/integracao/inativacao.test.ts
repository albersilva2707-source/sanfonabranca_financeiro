// Inativar pela API (T17), contra o Supabase local: a dívida continua e o inativo
// continua entrando no app para ver o próprio saldo. A Diretoria (consulta) não inativa.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

const JOAO = '10000000-0000-4000-8000-000000000005';

let gestor: SupabaseClient;
let diretoria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
});

afterAll(async () => {
  // devolve o seed como estava
  await gestor.from('pessoas').update({ ativo: true }).eq('id', JOAO);
});

const saldo = (cliente: SupabaseClient) =>
  cliente
    .from('saldo_brincante')
    .select('debito_centavos, pago_centavos, restante_centavos')
    .eq('pessoa_id', JOAO)
    .single();

it('inativo mantém a dívida e continua vendo o próprio saldo', async () => {
  const antes = await saldo(gestor);
  expect(antes.error).toBeNull();

  const inativar = await gestor.from('pessoas').update({ ativo: false }).eq('id', JOAO).select('ativo');
  expect(inativar.error).toBeNull();
  expect(inativar.data).toEqual([{ ativo: false }]);

  expect((await saldo(gestor)).data).toEqual(antes.data);
  const { cliente: joao } = await entrar('joao@sanfona.test');
  expect((await saldo(joao)).data).toEqual(antes.data);
  // e ainda pode pagar
  expect((await gestor.rpc('lancar_pagamento', { p_pessoa: JOAO, p_valor: 100 })).error).toBeNull();
});

it('a Diretoria (consulta) não inativa ninguém', async () => {
  const { data, error } = await diretoria.from('pessoas').update({ ativo: false }).eq('id', JOAO).select('id');
  expect(error).toBeNull();
  expect(data).toEqual([]); // a RLS ignora a gravação
});
