// Rifas pela API (T14), contra o Supabase local: o app manda a divisão como JSON.
// As regras em detalhe estão em supabase/tests/database/rifas.test.sql.
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

const MARIA = '10000000-0000-4000-8000-000000000004';
const JOAO = '10000000-0000-4000-8000-000000000005';

let gestor: SupabaseClient;
let diretoria: SupabaseClient;
let maria: SupabaseClient;
let joao: SupabaseClient;

beforeAll(async () => {
  ({ cliente: gestor } = await entrar('tesoureiro@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
  ({ cliente: joao } = await entrar('joao@sanfona.test'));
});

async function abatimentos(pessoa: string): Promise<number> {
  const { data, error } = await gestor
    .from('saldo_brincante')
    .select('abatimentos_centavos')
    .eq('pessoa_id', pessoa)
    .maybeSingle();
  if (error) throw error;
  return (data?.abatimentos_centavos as number | undefined) ?? 0;
}

async function novaRifa(): Promise<string> {
  // nome único: o banco local guarda as rifas entre execuções
  const nome = `Rifa ${Date.now()}`;
  const { data, error } = await gestor
    .from('rifas')
    .insert({ nome, valor_bilhete_centavos: 1000 })
    .select('id')
    .single();
  if (error) throw error;
  return data.id as string;
}

it('venda dividida e troca de beneficiário mudam o saldo de quem recebe, não de quem vendeu', async () => {
  const rifa = await novaRifa();
  const antes = { maria: await abatimentos(MARIA), joao: await abatimentos(JOAO) };

  const venda = await gestor.rpc('lancar_venda_rifa', {
    p_rifa: rifa,
    p_vendedor: MARIA,
    p_quantidade: 5,
    p_divisao: [
      { pessoa: JOAO, valor: 3000 },
      { pessoa: MARIA, valor: 2000 },
    ],
  });
  expect(venda.error).toBeNull();
  expect(await abatimentos(JOAO)).toBe(antes.joao + 3000);
  expect(await abatimentos(MARIA)).toBe(antes.maria + 2000);

  const troca = await gestor.rpc('trocar_beneficiarios', {
    p_venda: venda.data,
    p_divisao: [{ pessoa: JOAO, valor: 5000 }],
  });
  expect(troca.error).toBeNull();
  expect(await abatimentos(JOAO)).toBe(antes.joao + 5000);
  expect(await abatimentos(MARIA)).toBe(antes.maria);

  // Diretoria vê João como beneficiário atual
  const resumo = await diretoria.from('vendas_rifa_resumo').select('quantidade, beneficiarios').eq('id', venda.data);
  expect(resumo.data).toEqual([
    { quantidade: 5, beneficiarios: [{ pessoaId: JOAO, nome: 'João Brincante', valorCentavos: 5000 }] },
  ]);
  // Maria vendeu: vê a venda, mas não o crédito que foi para o livro-caixa de João
  const daMaria = await maria.from('vendas_rifa_resumo').select('quantidade, beneficiarios').eq('id', venda.data);
  expect(daMaria.data).toEqual([{ quantidade: 5, beneficiarios: [] }]);
});

it('soma diferente do valor da venda é recusada pelo banco (critério 4c)', async () => {
  const rifa = await novaRifa();
  const { error } = await gestor.rpc('lancar_venda_rifa', {
    p_rifa: rifa,
    p_vendedor: MARIA,
    p_quantidade: 5,
    p_divisao: [
      { pessoa: JOAO, valor: 3000 },
      { pessoa: MARIA, valor: 1900 },
    ],
  });
  expect(error?.code).toBe('QFE14');
});

it('Diretoria e brincante não lançam venda', async () => {
  const rifa = await novaRifa();
  for (const cliente of [diretoria, joao]) {
    const { error } = await cliente.rpc('lancar_venda_rifa', {
      p_rifa: rifa,
      p_vendedor: JOAO,
      p_quantidade: 1,
      p_divisao: null,
    });
    expect(error?.code).toBe('42501');
  }
});
