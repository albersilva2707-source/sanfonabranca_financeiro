// Histórico pela API (T16), contra o Supabase local: a view com o estorno ligado ao
// original, o autor visível ao brincante, e a RLS barrando o filtro por outra pessoa.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

const MARIA = '10000000-0000-4000-8000-000000000004';
const JOAO = '10000000-0000-4000-8000-000000000005';

let gestor: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

const linha = (cliente: SupabaseClient, id: string) =>
  cliente
    .from('historico_lancamentos')
    .select(
      'id, pessoa_nome, autor_nome, estorno_de, original_valor_centavos, estorno_id, estornado_por_nome, motivo_estorno',
    )
    .eq('id', id)
    .single();

it('Maria vê o pagamento estornado ligado ao estorno, com quem lançou e quem estornou', async () => {
  const pago = await gestor.rpc('lancar_pagamento', { p_pessoa: MARIA, p_valor: 1234 });
  expect(pago.error).toBeNull();
  const estorno = await gestor.rpc('estornar_lancamento', { p_lancamento: pago.data, p_motivo: 'Teste do histórico' });
  expect(estorno.error).toBeNull();

  const original = await linha(maria, pago.data as string);
  expect(original.error).toBeNull();
  expect(original.data).toMatchObject({
    pessoa_nome: 'Maria Brincante',
    autor_nome: 'Tesoureiro-chefe',
    estorno_id: estorno.data,
    estornado_por_nome: 'Tesoureiro-chefe',
    motivo_estorno: 'Teste do histórico',
  });
  expect((await linha(maria, estorno.data as string)).data).toMatchObject({
    estorno_de: pago.data,
    original_valor_centavos: 1234,
  });
});

it('Maria filtrando pelo João recebe uma lista vazia (a RLS garante)', async () => {
  const joao = await gestor.rpc('lancar_pagamento', { p_pessoa: JOAO, p_valor: 500 });
  expect(joao.error).toBeNull();

  const { data, error } = await maria.from('historico_lancamentos').select('id').eq('pessoa_id', JOAO).limit(5);
  expect(error).toBeNull();
  expect(data).toEqual([]);
  // a Diretoria vê
  expect((await linha(gestor, joao.data as string)).data?.pessoa_nome).toBe('João Brincante');
});
