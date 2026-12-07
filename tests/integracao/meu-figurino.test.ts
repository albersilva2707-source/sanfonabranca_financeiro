// Meu figurino pela API (T15), contra o Supabase local: o brincante lê o próprio saldo,
// figurino e parcelas com os mesmos valores que a Diretoria vê para ele.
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

// as mesmas consultas de src/data/lancamentos.ts e src/data/parcelas.ts
const saldo = (cliente: SupabaseClient, pessoa: string) =>
  cliente
    .from('saldo_brincante')
    .select('debito_centavos, pago_centavos, abatimentos_centavos, restante_centavos, credito_a_favor_centavos, isento')
    .eq('pessoa_id', pessoa)
    .maybeSingle();
const figurino = (cliente: SupabaseClient, pessoa: string) =>
  cliente.from('pessoas').select('valor_figurino_centavos, tipo:tipos_figurino(nome)').eq('id', pessoa).single();
const parcelas = (cliente: SupabaseClient, pessoa: string) =>
  cliente.from('parcelas').select('id, numero, vencimento, valor_centavos').eq('pessoa_id', pessoa).order('numero');

it('Maria vê o próprio saldo igual ao que a Diretoria vê, com débito (aberto ou fechado)', async () => {
  const daDiretoria = await saldo(gestor, MARIA);
  const daMaria = await saldo(maria, MARIA);

  expect(daMaria.error).toBeNull();
  expect(daMaria.data).toEqual(daDiretoria.data);
  expect(daMaria.data?.debito_centavos).toBeGreaterThan(0);
});

it('Maria vê o nome do próprio tipo e as próprias parcelas, iguais aos da Diretoria', async () => {
  expect((await figurino(maria, MARIA)).data).toEqual((await figurino(gestor, MARIA)).data);
  expect((await figurino(maria, MARIA)).data?.tipo).not.toBeNull();
  expect((await parcelas(maria, MARIA)).data).toEqual((await parcelas(gestor, MARIA)).data);
});

it('Maria não vê o saldo nem as parcelas de outro brincante', async () => {
  expect((await saldo(maria, JOAO)).data).toBeNull();
  expect((await parcelas(maria, JOAO)).data).toEqual([]);
});
