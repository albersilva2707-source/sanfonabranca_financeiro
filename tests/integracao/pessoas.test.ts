// Busca e troca de papel pela API, como o app faz (T4), contra o Supabase local.
import type { SupabaseClient } from '@supabase/supabase-js';

import { padraoBusca } from '@/lib/pessoa';

import { cadastrarPessoa, emailUnico, entrar } from './ambiente';

let gestor: SupabaseClient;
let tokenGestor: string;
let diretoria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor, token: tokenGestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
});

async function buscar(cliente: SupabaseClient, texto: string) {
  const { data, error } = await cliente.from('pessoas').select('nome').ilike('nome', padraoBusca(texto)!);
  if (error) throw error;
  return data.map((p) => p.nome);
}

it('busca por trecho do nome, sem diferenciar maiúsculas', async () => {
  expect(await buscar(gestor, 'mARIA')).toContain('Maria Brincante');
});

it('% e * digitados não viram curinga', async () => {
  expect(await buscar(gestor, '%')).toEqual([]);
  expect(await buscar(gestor, '*')).toEqual([]);
});

it('gestor muda o papel de alguém', async () => {
  const email = emailUnico('papel');
  const { corpo } = await cadastrarPessoa(tokenGestor, { nome: 'Troca Papel', email, papel: 'brincante' });
  const { data, error } = await gestor.from('pessoas').update({ papel: 'diretoria' }).eq('id', corpo.pessoa.id).select('id, papel');
  expect(error).toBeNull();
  expect(data).toEqual([{ id: corpo.pessoa.id, papel: 'diretoria' }]);
});

it('Diretoria (consulta) tenta mudar papel: nenhuma linha muda (a tela avisa sem permissão)', async () => {
  const { data: maria } = await diretoria.from('pessoas').select('id').eq('email', 'maria@sanfona.test').single();
  const { data, error } = await diretoria.from('pessoas').update({ papel: 'gestor' }).eq('id', maria!.id).select('id');
  expect(error).toBeNull();
  expect(data).toEqual([]);
});
