// Rotas protegidas por sessão e papel.
// Padrão: https://docs.expo.dev/router/advanced/authentication/ e
// https://docs.expo.dev/router/advanced/protected/ (Stack.Protected com guard).
// A tela esconde o que o papel não pode ver; quem impede o acesso aos dados é a RLS.
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';

import { SessaoProvider, useSessao } from '@/data/auth';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SessaoProvider>
      <ControleSplash />
      <Navegacao />
    </SessaoProvider>
  );
}

function ControleSplash() {
  const { carregando } = useSessao();
  if (!carregando) SplashScreen.hide();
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
    </Stack>
  );
}
