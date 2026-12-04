// Tipos de figurino pela API, como o app faz (T6), contra o Supabase local.
import type { SupabaseClient } from '@supabase/supabase-js';

import { cadastrarPessoa, emailUnico, entrar } from './ambiente';

const CAMPOS = 'id, nome, valorFixadoCentavos:valor_fixado_centavos';

let gestor: SupabaseClient;
let tokenGestor: string;
let diretoria: SupabaseClient;
let maria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor, token: tokenGestor } = await entrar('figurinista@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
});

/** Nome que não colide com execuções anteriores (o banco local não é zerado entre rodadas). */
const nomeUnico = (base: string) => `${base} ${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

it('gestor cria um tipo, fixa o valor e atribui a um brincante', async () => {
  const nome = nomeUnico('Noiva');
  const criado = await gestor.from('tipos_figurino').insert({ nome, valor_fixado_centavos: 20000 }).select(CAMPOS);
  expect(criado.error).toBeNull();
  const tipo = criado.data![0];
  expect(tipo).toMatchObject({ nome, valorFixadoCentavos: 20000 });

  const { corpo } = await cadastrarPessoa(tokenGestor, { nome: 'Com Figurino', email: emailUnico('tipo'), papel: 'brincante' });
  const atribuido = await gestor
    .from('pessoas')
    .update({ tipo_figurino_id: tipo.id })
    .eq('id', corpo.pessoa.id)
    .select('tipoFigurinoId:tipo_figurino_id');
  expect(atribuido).toMatchObject({ error: null, data: [{ tipoFigurinoId: tipo.id }] });
});

it('nome repetido volta com o código 23505 (a tela mostra "Já existe")', async () => {
  const { error } = await gestor.from('tipos_figurino').insert({ nome: ' dama ' }).select(CAMPOS);
  expect(error?.code).toBe('23505');
});

it('Diretoria vê os tipos, mas não cria nem altera', async () => {
  const lidos = await diretoria.from('tipos_figurino').select(CAMPOS).order('nome');
  expect(lidos.data?.map((t) => t.nome)).toEqual(expect.arrayContaining(['Cavalheiro', 'Dama', 'Noiva']));

  const criado = await diretoria.from('tipos_figurino').insert({ nome: nomeUnico('Hack') }).select(CAMPOS);
  expect(criado.error?.code).toBe('42501');

  const dama = lidos.data!.find((t) => t.nome === 'Dama')!;
  const alterado = await diretoria.from('tipos_figurino').update({ valor_fixado_centavos: 1 }).eq('id', dama.id).select('id');
  expect(alterado).toMatchObject({ error: null, data: [] });
});

it('brincante só enxerga o tipo do próprio figurino', async () => {
  const { data, error } = await maria.from('tipos_figurino').select('nome');
  expect(error).toBeNull();
  expect(data).toEqual([{ nome: 'Dama' }]);
});
