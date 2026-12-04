// Sessão do app: quem está logado e qual área (Diretoria ou brincante) pode ver.
// Padrão SessionProvider + useSession: https://docs.expo.dev/router/advanced/authentication/
// Login por código: https://supabase.com/docs/guides/auth/auth-email-passwordless (With OTP)
import type { Session } from '@supabase/supabase-js';
import { createContext, use, useEffect, useState, type PropsWithChildren } from 'react';

import {
  areaDoPapel,
  codigoValido,
  emailValido,
  mensagemErroCodigo,
  mensagemErroEnvio,
  normalizarEmail,
  type Area,
  type Papel,
} from '@/lib/login';

import { supabase } from './supabase';

export type Pessoa = { id: string; nome: string; papel: Papel; ativo: boolean };

type Sessao = {
  carregando: boolean;
  session: Session | null;
  pessoa: Pessoa | null;
  area: Area | null;
  /** Logado, mas não foi possível ler o cadastro (ex.: sem internet). */
  semConexao: boolean;
  tentarDeNovo: () => void;
  /** Relê o próprio cadastro (ex.: depois de mudar o próprio papel). */
  recarregarPessoa: () => void;
  /** Envia o código de 6 dígitos. Devolve uma mensagem de erro, ou null se deu certo. */
  enviarCodigo: (email: string) => Promise<string | null>;
  /** Confere o código. Devolve uma mensagem de erro, ou null se entrou. */
  confirmarCodigo: (email: string, codigo: string) => Promise<string | null>;
  sair: () => Promise<void>;
};

const SessaoContext = createContext<Sessao | null>(null);

export function useSessao(): Sessao {
  const valor = use(SessaoContext);
  if (!valor) throw new Error('useSessao precisa estar dentro de <SessaoProvider>');
  return valor;
}

async function enviarCodigo(emailDigitado: string): Promise<string | null> {
  const email = normalizarEmail(emailDigitado);
  if (!emailValido(email)) return 'Digite um e-mail válido.';
  // shouldCreateUser: false → só entra quem um gestor cadastrou.
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  return error ? mensagemErroEnvio(error) : null;
}

async function confirmarCodigo(emailDigitado: string, codigoDigitado: string): Promise<string | null> {
  const codigo = codigoDigitado.trim();
  if (!codigoValido(codigo)) return 'O código tem 6 números.';
  const { error } = await supabase.auth.verifyOtp({
    email: normalizarEmail(emailDigitado),
    token: codigo,
    type: 'email',
  });
  return error ? mensagemErroCodigo(error) : null;
}

async function sair(): Promise<void> {
  await supabase.auth.signOut();
}

export function SessaoProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Resultado da leitura do cadastro, marcado com a chave "usuário:tentativa" que o gerou.
  const [resultado, setResultado] = useState<{ chave: string; pessoa: Pessoa | null; falhou: boolean } | null>(
    null,
  );
  const [tentativa, setTentativa] = useState(0);
  const usuarioId = session?.user.id;
  const chave = usuarioId ? `${usuarioId}:${tentativa}` : null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    // Não chamar outras funções do Supabase dentro deste callback: só guardar a sessão.
    const { data } = supabase.auth.onAuthStateChange((_evento, nova) => setSession(nova));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!chave || !usuarioId) return;
    let ativo = true;
    supabase
      .from('pessoas')
      .select('id, nome, papel, ativo')
      .eq('id', usuarioId)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error) {
          // Falha de rede/servidor: mantém a sessão e deixa tentar de novo.
          setResultado({ chave, pessoa: null, falhou: true });
          return;
        }
        setResultado({ chave, pessoa: (data as Pessoa | null) ?? null, falhou: false });
        // Logado no Auth mas sem cadastro em pessoas: não entra.
        if (!data) void supabase.auth.signOut();
      });
    return () => {
      ativo = false;
    };
  }, [chave, usuarioId]);

  // Só vale o resultado da leitura atual; enquanto ela não chega, está carregando.
  const atual = resultado && resultado.chave === chave ? resultado : null;
  const pessoa = atual?.pessoa ?? null;
  const semConexao = !!atual?.falhou;
  const carregando = session === undefined || (!!chave && !atual);
  const area = session ? areaDoPapel(pessoa) : null;

  return (
    <SessaoContext
      value={{
        carregando,
        session: session ?? null,
        pessoa,
        area,
        semConexao,
        tentarDeNovo: () => setTentativa((t) => t + 1),
        recarregarPessoa: () => setTentativa((t) => t + 1),
        enviarCodigo,
        confirmarCodigo,
        sair,
      }}
    >
      {children}
    </SessaoContext>
  );
}
