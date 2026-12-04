import { Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { texto } from '@/components/tema';
import { useSessao } from '@/data/auth';

export default function SemConexao() {
  const { tentarDeNovo, sair } = useSessao();
  return (
    <Tela>
      <Text accessibilityRole="header" style={texto.titulo}>
        Sem conexão
      </Text>
      <Text style={texto.corpo}>
        Não conseguimos falar com o servidor. Verifique sua internet e tente de novo.
      </Text>
      <Botao titulo="Tentar de novo" onPress={tentarDeNovo} />
      <Botao titulo="Sair" variante="link" onPress={sair} />
    </Tela>
  );
}
