// Auditoria de RLS pela API (T18), contra o Supabase local: o mesmo que
// supabase/tests/database/rls_auditoria.test.sql, mas pelo caminho que um app
// adulterado usaria (PostgREST com o token de cada papel).
import type { SupabaseClient } from '@supabase/supabase-js';

import { entrar } from './ambiente';

const JOAO = '10000000-0000-4000-8000-000000000005';
const MARIA = '10000000-0000-4000-8000-000000000004';

let maria: SupabaseClient;
let diretoria: SupabaseClient;

beforeAll(async () => {
  ({ cliente: maria } = await entrar('maria@sanfona.test'));
  ({ cliente: diretoria } = await entrar('diretoria@sanfona.test'));
});

describe('brincante (Maria) pedindo dados do João direto na API', () => {
  it.each([
    ['pessoas', 'id'],
    ['parcelas', 'pessoa_id'],
    ['lancamentos', 'pessoa_id'],
    ['saldo_brincante', 'pessoa_id'],
    ['historico_lancamentos', 'pessoa_id'],
  ])('%s volta vazio', async (tabela, coluna) => {
    const { data, error } = await maria.from(tabela).select('*').eq(coluna, JOAO);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it.each(['gastos', 'rateio_base', 'painel_totais'])('%s volta vazio', async (tabela) => {
    const { data, error } = await maria.from(tabela).select('*');
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  // Maria vê as vendas de rifa que ela mesma fez (ver rifas.test.ts), então aqui o
  // teste cria uma venda do João e confere que só a Diretoria a enxerga.
  it('vendas_rifa_resumo não mostra a venda do João', async () => {
    const { cliente: gestor } = await entrar('tesoureiro@sanfona.test');
    const rifa = await gestor
      .from('rifas')
      .insert({ nome: `Rifa RLS ${Date.now()}`, valor_bilhete_centavos: 1000 })
      .select('id')
      .single();
    expect(rifa.error).toBeNull();
    const venda = await gestor.rpc('lancar_venda_rifa', {
      p_rifa: rifa.data!.id,
      p_vendedor: JOAO,
      p_quantidade: 1,
      p_divisao: null,
    });
    expect(venda.error).toBeNull();

    const daDiretoria = await diretoria.from('vendas_rifa_resumo').select('id').eq('id', venda.data);
    expect(daDiretoria.data).toEqual([{ id: venda.data }]);
    const daMaria = await maria.from('vendas_rifa_resumo').select('id').eq('vendedor_id', JOAO);
    expect(daMaria.error).toBeNull();
    expect(daMaria.data).toEqual([]);
  });

  it('o saldo sem filtro traz só o dela', async () => {
    const { data } = await maria.from('saldo_brincante').select('pessoa_id');
    expect(data).toEqual([{ pessoa_id: MARIA }]);
  });

  it('a lista de inadimplentes volta vazia', async () => {
    const { data, error } = await maria.rpc('inadimplentes', { p_hoje: '2099-01-01' });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});

describe('Diretoria (consulta) gravando direto na API', () => {
  it('lê o saldo do João', async () => {
    const { data } = await diretoria.from('saldo_brincante').select('pessoa_id').eq('pessoa_id', JOAO);
    expect(data).toEqual([{ pessoa_id: JOAO }]);
  });

  it.each([
    ['lancar_pagamento', { p_pessoa: JOAO, p_valor: 100 }],
    ['lancar_ajuda_bracal', { p_pessoa: JOAO, p_descricao: 'Costura', p_valor: 100 }],
    ['lancar_isencao', { p_pessoa: JOAO, p_modo: 'total', p_valor: null, p_percentual: null, p_motivo: 'Tentativa' }],
    ['fechar_rateio', {}],
  ])('%s é recusado (42501)', async (rpc, args) => {
    const { error } = await diretoria.rpc(rpc, args);
    expect(error?.code).toBe('42501');
  });

  it('lançar gasto é recusado pela RLS', async () => {
    const { error } = await diretoria
      .from('gastos')
      .insert({ descricao: 'Bolo', categoria: 'alimentacao', valor_centavos: 100, data: '2026-05-01' });
    expect(error?.code).toBe('42501');
  });

  it('apagar lançamento é recusado (não há permissão de DELETE)', async () => {
    const { error } = await diretoria.from('lancamentos').delete().eq('pessoa_id', JOAO);
    expect(error?.code).toBe('42501');
  });

  it('editar o nome do João é ignorado', async () => {
    const { data, error } = await diretoria.from('pessoas').update({ nome: 'Mudado' }).eq('id', JOAO).select('id');
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
