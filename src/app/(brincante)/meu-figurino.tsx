// Provisório (T3): a tela de verdade vem na T15.
import { Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { texto } from '@/components/tema';
import { useSessao } from '@/data/auth';

export default function MeuFigurino() {
  const { pessoa, sair } = useSessao();
  return (
    <Tela>
      <Text accessibilityRole="header" style={texto.titulo}>
        Meu figurino
      </Text>
      <Text style={texto.corpo}>Olá, {pessoa?.nome}.</Text>
      <Text style={texto.pequeno}>Em breve: valor do figurino, quanto já pagou e as próximas parcelas.</Text>
      <Botao titulo="Sair" variante="link" onPress={sair} />
    </Tela>
  );
}
