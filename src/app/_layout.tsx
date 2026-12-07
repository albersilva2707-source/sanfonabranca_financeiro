// Rotas protegidas por sessão e papel.
// Padrão: https://docs.expo.dev/router/advanced/authentication/ e
// https://docs.expo.dev/router/advanced/protected/ (Stack.Protected com guard).
// A tela esconde o que o papel não pode ver; quem impede o acesso aos dados é a RLS.
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';

import { cores } from '@/components/tema';
import { SessaoProvider, useSessao } from '@/data/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [clienteQuery] = useState(() => new QueryClient());
  return (
    <QueryClientProvider client={clienteQuery}>
      <SessaoProvider>
        <ControleSplash />
        <LimparDadosAoSair />
        <Navegacao />
      </SessaoProvider>
    </QueryClientProvider>
  );
}

function ControleSplash() {
  const { carregando } = useSessao();
  if (!carregando) SplashScreen.hide();
  return null;
}

/** Ao sair, apaga os dados em cache: a próxima pessoa no mesmo celular não vê nada do anterior. */
function LimparDadosAoSair() {
  const { session } = useSessao();
  const clienteQuery = useQueryClient();
  const usuarioId = session?.user.id;
  useEffect(() => {
    if (!usuarioId) clienteQuery.clear();
  }, [usuarioId, clienteQuery]);
  return null;
}

function Navegacao() {
  const { session, area, semConexao } = useSessao();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!session}>
        <Stack.Screen name="login" />
      </Stack.Protected>
      <Stack.Protected guard={semConexao}>
        <Stack.Screen name="sem-conexao" />
      </Stack.Protected>
      <Stack.Protected guard={area === 'diretoria'}>
        <Stack.Screen name="(diretoria)" />
      </Stack.Protected>
      <Stack.Protected guard={area === 'brincante'}>
        <Stack.Screen name="(brincante)" />
      </Stack.Protected>
      {/* Diretoria e brincante: o que cada um vê é a RLS que decide */}
      <Stack.Protected guard={Boolean(session) && !semConexao}>
        <Stack.Screen
          name="historico"
          options={{ headerShown: true, title: 'Histórico', headerTintColor: cores.primaria, headerBackTitle: 'Voltar' }}
        />
      </Stack.Protected>
    </Stack>
  );
}
