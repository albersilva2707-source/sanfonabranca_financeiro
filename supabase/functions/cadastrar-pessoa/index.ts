// Edge Function: um gestor cadastra uma pessoa (login no Auth + linha em pessoas).
//
// POST /functions/v1/cadastrar-pessoa   (Authorization: Bearer <JWT do gestor>)
// Corpo:  { nome: string (1–120), email: string, papel: 'gestor' | 'diretoria' | 'brincante' }
// 201  →  { pessoa: { id, nome, email, papel, ativo } }
// Erro →  { error: { code, message } }
//   401 NAO_AUTENTICADO · 403 SEM_PERMISSAO · 405 METODO_NAO_PERMITIDO
//   409 EMAIL_JA_CADASTRADO · 422 DADOS_INVALIDOS · 500 ERRO_INTERNO
//
// Segurança: a chave de administrador (ctx.supabaseAdmin) só cria/remove o login no Auth.
// A linha em pessoas é gravada como o próprio gestor (ctx.supabase), então a RLS confere de novo.
// Padrão withSupabase: https://supabase.com/docs/guides/functions/auth
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';

const PAPEIS = ['gestor', 'diretoria', 'brincante'] as const;
type Papel = (typeof PAPEIS)[number];
type Entrada = { nome: string; email: string; papel: Papel };

function erro(status: number, code: string, message: string): Response {
  return Response.json({ error: { code, message } }, { status });
}

/** Valida o corpo. Devolve os dados limpos ou a mensagem do primeiro problema. */
function validar(corpo: unknown): Entrada | string {
  if (typeof corpo !== 'object' || corpo === null) return 'Envie nome, e-mail e papel.';
  const { nome, email, papel } = corpo as Record<string, unknown>;
  if (typeof nome !== 'string' || nome.trim().length < 1 || nome.trim().length > 120) {
    return 'O nome precisa ter entre 1 e 120 caracteres.';
  }
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return 'E-mail inválido.';
  }
  if (typeof papel !== 'string' || !(PAPEIS as readonly string[]).includes(papel)) {
    return 'Papel deve ser gestor, diretoria ou brincante.';
  }
  return { nome: nome.trim(), email: email.trim().toLowerCase(), papel: papel as Papel };
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return erro(405, 'METODO_NAO_PERMITIDO', 'Use POST.');
    if (!ctx.userClaims) return erro(401, 'NAO_AUTENTICADO', 'Faça login novamente.');

    // Autoriza antes de olhar o corpo: só gestor ativo (mesma regra da RLS).
    const { data: gestor, error: erroPapel } = await ctx.supabase.rpc('is_gestor');
    if (erroPapel) {
      console.error('is_gestor falhou', erroPapel.code);
      return erro(500, 'ERRO_INTERNO', 'Não foi possível verificar sua permissão.');
    }
    if (gestor !== true) return erro(403, 'SEM_PERMISSAO', 'Só gestores podem cadastrar pessoas.');

    let corpo: unknown;
    try {
      corpo = await req.json();
    } catch {
      return erro(422, 'DADOS_INVALIDOS', 'Envie nome, e-mail e papel.');
    }
    const entrada = validar(corpo);
    if (typeof entrada === 'string') return erro(422, 'DADOS_INVALIDOS', entrada);

    // 1. Login no Auth (só o administrador pode criar usuários).
    const { data: criado, error: erroAuth } = await ctx.supabaseAdmin.auth.admin.createUser({
      email: entrada.email,
      email_confirm: true,
    });
    if (erroAuth || !criado.user) {
      if (erroAuth?.code === 'email_exists') {
        return erro(409, 'EMAIL_JA_CADASTRADO', 'Já existe uma pessoa com este e-mail.');
      }
      console.error('createUser falhou', erroAuth?.status, erroAuth?.code);
      return erro(500, 'ERRO_INTERNO', 'Não foi possível criar o acesso.');
    }

    // 2. Cadastro em pessoas, como o gestor (RLS confere is_gestor de novo).
    const { data: pessoa, error: erroPessoa } = await ctx.supabase
      .from('pessoas')
      .insert({ id: criado.user.id, ...entrada })
      .select('id, nome, email, papel, ativo')
      .single();

    if (erroPessoa) {
      // Desfaz o login criado para não sobrar acesso sem cadastro.
      const { error: erroDesfazer } = await ctx.supabaseAdmin.auth.admin.deleteUser(criado.user.id);
      if (erroDesfazer) console.error('deleteUser falhou ao desfazer', criado.user.id, erroDesfazer.code);
      if (erroPessoa.code === '23505') {
        return erro(409, 'EMAIL_JA_CADASTRADO', 'Já existe uma pessoa com este e-mail.');
      }
      console.error('insert em pessoas falhou', erroPessoa.code);
      return erro(500, 'ERRO_INTERNO', 'Não foi possível salvar o cadastro.');
    }

    return Response.json({ pessoa }, { status: 201 });
  }),
};
