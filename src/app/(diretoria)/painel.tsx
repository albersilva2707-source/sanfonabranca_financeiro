// Provisório (T3): o painel de verdade vem na T17.
import { Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { texto } from '@/components/tema';
import { useSessao } from '@/data/auth';

export default function Painel() {
  const { pessoa, sair } = useSessao();
  return (
    <Tela>
      <Text accessibilityRole="header" style={texto.titulo}>
        Painel da Diretoria
      </Text>
      <Text style={texto.corpo}>Olá, {pessoa?.nome}.</Text>
      <Text style={texto.pequeno}>
        {pessoa?.papel === 'gestor' ? 'Você é gestor: pode lançar e alterar.' : 'Você tem acesso de consulta.'}
      </Text>
      <Botao titulo="Sair" variante="link" onPress={sair} />
    </Tela>
  );
}
