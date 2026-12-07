// Área da Diretoria. Figurinos: todos veem. Telas de alterar só existem para gestor
// (a RLS e a Edge Function barram os outros de qualquer forma).
import { Stack } from 'expo-router';

import { cores } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { ehGestor } from '@/lib/login';

export default function LayoutDiretoria() {
  const { pessoa } = useSessao();
  return (
    <Stack screenOptions={{ headerTintColor: cores.primaria, headerBackTitle: 'Voltar' }}>
      <Stack.Screen name="painel" options={{ headerShown: false }} />
      <Stack.Screen name="figurinos/index" options={{ title: 'Figurinos' }} />
      <Stack.Screen name="figurinos/[id]" options={{ title: 'Figurino' }} />
      <Stack.Screen name="gastos/index" options={{ title: 'Gastos' }} />
      <Stack.Screen name="gastos/[id]" options={{ title: 'Gasto' }} />
      <Stack.Screen name="relatorio" options={{ title: 'Relatório de gastos' }} />
      <Stack.Screen name="brincantes/index" options={{ title: 'Brincantes' }} />
      <Stack.Screen name="brincantes/[id]" options={{ title: 'Brincante' }} />
      <Stack.Screen name="rifas/index" options={{ title: 'Rifas' }} />
      <Stack.Screen name="rifas/[id]" options={{ title: 'Rifa' }} />
      <Stack.Protected guard={ehGestor(pessoa)}>
        <Stack.Screen name="usuarios/index" options={{ title: 'Usuários e papéis' }} />
        <Stack.Screen name="usuarios/nova" options={{ title: 'Cadastrar pessoa' }} />
        <Stack.Screen name="usuarios/[id]" options={{ title: 'Editar pessoa' }} />
        <Stack.Screen name="figurinos/editar" options={{ title: 'Tipo de figurino' }} />
        <Stack.Screen name="gastos/novo" options={{ title: 'Lançar gasto' }} />
        <Stack.Screen name="fechar-rateio" options={{ title: 'Fechar rateio' }} />
        <Stack.Screen name="lancar" options={{ title: 'Lançar' }} />
        <Stack.Screen name="rifas/editar" options={{ title: 'Rifa' }} />
      </Stack.Protected>
    </Stack>
  );
}
