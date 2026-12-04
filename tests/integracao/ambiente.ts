/// <reference types="node" />
// Apoio aos testes de integração: fala com o Supabase local (npx supabase start).
import { execSync } from 'node:child_process';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function lerStatus(): Record<string, string> {
  const saida = execSync('npx supabase status -o env', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const valores: Record<string, string> = {};
  for (const linha of saida.split(/\r?\n/)) {
    const m = /^(\w+)="?(.*?)"?$/.exec(linha);
    if (m) valores[m[1]] = m[2];
  }
  return valores;
}

const status = lerStatus();
export const API_URL = status.API_URL;
const CHAVE_PUBLICAVEL = status.PUBLISHABLE_KEY;
const MAILPIT_URL = status.MAILPIT_URL;

export function novoCliente(): SupabaseClient {
  return createClient(API_URL, CHAVE_PUBLICAVEL, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** E-mail único por execução, para os testes poderem rodar de novo sem db reset. */
export function emailUnico(prefixo: string): string {
  return `${prefixo}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@sanfona.test`;
}

async function codigoRecebido(email: string, depoisDe: number): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const resposta = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
    const { messages = [] } = (await resposta.json()) as { messages?: { ID: string; Created: string }[] };
    const nova = messages.find((m) => Date.parse(m.Created) >= depoisDe);
    if (nova) {
      const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${nova.ID}`)).json()) as { Text?: string };
      const codigo = /\b(\d{6})\b/.exec(msg.Text ?? '')?.[1];
      if (codigo) return codigo;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Nenhum código chegou para ${email}`);
}

/** Login real por código: pede o código, lê no Mailpit e confirma. Devolve o token de acesso. */
export async function entrar(email: string): Promise<{ cliente: SupabaseClient; token: string }> {
  const cliente = novoCliente();
  const inicio = Date.now() - 1000;
  const envio = await cliente.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (envio.error) throw new Error(`Envio do código falhou para ${email}: ${envio.error.message}`);
  const codigo = await codigoRecebido(email, inicio);
  const { data, error } = await cliente.auth.verifyOtp({ email, token: codigo, type: 'email' });
  if (error || !data.session) throw new Error(`Login falhou para ${email}: ${error?.message}`);
  return { cliente, token: data.session.access_token };
}

/** Chama a Edge Function cadastrar-pessoa e devolve status + corpo, sem interpretar. */
export async function cadastrarPessoa(token: string | null, corpo: unknown) {
  const cabecalhos: Record<string, string> = {
    apikey: CHAVE_PUBLICAVEL,
    'Content-Type': 'application/json',
  };
  if (token) cabecalhos.Authorization = `Bearer ${token}`;
  const resposta = await fetch(`${API_URL}/functions/v1/cadastrar-pessoa`, {
    method: 'POST',
    headers: cabecalhos,
    body: JSON.stringify(corpo),
  });
  const texto = await resposta.text();
  let json: any = null;
  try {
    json = JSON.parse(texto);
  } catch {
    json = texto;
  }
  return { status: resposta.status, corpo: json };
}
