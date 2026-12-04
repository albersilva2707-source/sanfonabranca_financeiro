// Regras puras do cadastro de pessoas e papéis (testadas em tests/pessoa.test.ts).
import { z } from 'zod';

import type { Papel } from './login';

export const PAPEIS = ['gestor', 'diretoria', 'brincante'] as const satisfies readonly Papel[];

export const ROTULO_PAPEL: Record<Papel, string> = {
  gestor: 'Gestor',
  diretoria: 'Diretoria (consulta)',
  brincante: 'Brincante',
};

export const DESCRICAO_PAPEL: Record<Papel, string> = {
  gestor: 'Lança e altera tudo.',
  diretoria: 'Vê tudo, mas não altera nada.',
  brincante: 'Vê só o próprio figurino e saldo.',
};

// Mesmas regras que a Edge Function cadastrar-pessoa confere no servidor.
export const esquemaNovaPessoa = z.object({
  nome: z.string().trim().min(1, 'Informe o nome.').max(120, 'Use até 120 caracteres.'),
  email: z.string().trim().toLowerCase().pipe(z.email('E-mail inválido.')),
  papel: z.enum(PAPEIS, { error: 'Escolha um papel.' }),
});

export type NovaPessoa = z.output<typeof esquemaNovaPessoa>;

const ERROS_CADASTRO: Record<string, string> = {
  EMAIL_JA_CADASTRADO: 'Já existe uma pessoa com este e-mail.',
  SEM_PERMISSAO: 'Só gestores podem cadastrar pessoas.',
  DADOS_INVALIDOS: 'Confira nome, e-mail e papel.',
  NAO_AUTENTICADO: 'Sua sessão expirou. Entre de novo.',
};

export function mensagemErroCadastro(code: string | undefined): string {
  return (code && ERROS_CADASTRO[code]) || 'Não foi possível cadastrar agora. Tente de novo.';
}

export function mensagemErroPapel(erro: { code?: string }): string {
  if (erro.code === 'P0001') {
    return 'Não é possível ficar sem nenhum gestor ativo. Promova outra pessoa a gestor antes.';
  }
  if (erro.code === 'QFE04') return 'O rateio já foi fechado: o figurino não pode mais ser trocado.';
  return 'Não foi possível salvar. Tente de novo.';
}

/**
 * Padrão para busca por trecho do nome (ilike), com % e _ tratados como texto.
 * O * é removido: o PostgREST o troca por % antes de chegar ao banco, então não há como escapá-lo.
 */
export function padraoBusca(texto: string): string | null {
  const limpo = texto.replaceAll('*', '').trim();
  if (!limpo) return null;
  return `%${limpo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
