// Área da Diretoria. As telas de usuários só existem para gestor (a RLS e a
// Edge Function barram os outros de qualquer forma).
import { Stack } from 'expo-router';

import { cores } from '@/components/tema';
import { useSessao } from '@/data/auth';

export default function LayoutDiretoria() {
  const { pessoa } = useSessao();
  return (
    <Stack screenOptions={{ headerTintColor: cores.primaria, headerBackTitle: 'Voltar' }}>
      <Stack.Screen name="painel" options={{ headerShown: false }} />
      <Stack.Protected guard={pessoa?.papel === 'gestor'}>
        <Stack.Screen name="usuarios/index" options={{ title: 'Usuários e papéis' }} />
        <Stack.Screen name="usuarios/nova" options={{ title: 'Cadastrar pessoa' }} />
        <Stack.Screen name="usuarios/[id]" options={{ title: 'Mudar papel' }} />
      </Stack.Protected>
    </Stack>
  );
}
