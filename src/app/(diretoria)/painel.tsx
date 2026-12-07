// Provisório (T3/T4): o painel de verdade vem na T17.
import { useRouter } from 'expo-router';
import { Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useRateio } from '@/data/rateio';
import { formatarDataLocal } from '@/lib/gasto';

export default function Painel() {
  const router = useRouter();
  const { pessoa, sair } = useSessao();
  const rateio = useRateio();
  const gestor = pessoa?.papel === 'gestor';
  const fechadoEm = rateio.data?.fechadoEm;
  return (
    <Tela>
      <Text accessibilityRole="header" style={texto.titulo}>
        Painel da Diretoria
      </Text>
      <Text style={texto.corpo}>Olá, {pessoa?.nome}.</Text>
      <Text style={texto.pequeno}>
        {gestor ? 'Você é gestor: pode lançar e alterar.' : 'Você tem acesso de consulta.'}
      </Text>
      {rateio.data ? (
        <Text style={texto.corpo}>
          {fechadoEm ? `Rateio: fechado em ${formatarDataLocal(new Date(fechadoEm))}` : 'Rateio: aberto'}
        </Text>
      ) : null}
      <Botao titulo="Figurinos" onPress={() => router.push('/figurinos')} />
      <Botao titulo="Gastos" onPress={() => router.push('/gastos')} />
      <Botao titulo="Relatório de gastos" onPress={() => router.push('/relatorio')} />
      <Botao titulo="Rifas" onPress={() => router.push('/rifas')} />
      <Botao titulo="Histórico" onPress={() => router.push('/historico')} />
      {gestor ? <Botao titulo="Lançar" onPress={() => router.push('/lancar')} /> : null}
      {gestor ? <Botao titulo="Usuários e papéis" onPress={() => router.push('/usuarios')} /> : null}
      {gestor && rateio.data && !fechadoEm ? (
        <Botao titulo="Fechar rateio" variante="link" onPress={() => router.push('/fechar-rateio')} />
      ) : null}
      <Botao titulo="Sair" variante="link" onPress={sair} />
    </Tela>
  );
}
