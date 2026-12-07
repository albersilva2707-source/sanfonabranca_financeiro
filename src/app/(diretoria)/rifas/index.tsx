// Rifas: bilhetes vendidos e total de cada rifa (view rifas_resumo, sem as vendas
// estornadas). A Diretoria vê; o gestor também cadastra. Toque abre as vendas.
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { type RifaResumo, useRifas } from '@/data/rifas';
import { formatarReais } from '@/lib/money';

export default function Rifas() {
  const router = useRouter();
  const { pessoa } = useSessao();
  const gestor = pessoa?.papel === 'gestor';
  const rifas = useRifas();

  return (
    <Tela comCabecalho>
      {gestor ? <Botao titulo="Nova rifa" onPress={() => router.push('/rifas/editar')} /> : null}
      {rifas.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando rifas" color={cores.primaria} />
      ) : rifas.isError ? (
        <View accessibilityRole="alert" style={styles.estado}>
          <Text style={texto.corpo}>Não foi possível carregar as rifas.</Text>
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void rifas.refetch()} />
        </View>
      ) : rifas.data.length === 0 ? (
        <Text style={[texto.corpo, styles.estado]}>
          {gestor ? 'Nenhuma rifa cadastrada. Cadastre a rifa com o valor do bilhete.' : 'Nenhuma rifa cadastrada ainda.'}
        </Text>
      ) : (
        <View>
          {rifas.data.map((rifa, i) => (
            <View key={rifa.id}>
              {i > 0 ? <View style={styles.separador} /> : null}
              <ItemRifa rifa={rifa} onPress={() => router.push({ pathname: '/rifas/[id]', params: { id: rifa.id } })} />
            </View>
          ))}
        </View>
      )}
    </Tela>
  );
}

function ItemRifa({ rifa, onPress }: { rifa: RifaResumo; onPress: () => void }) {
  const detalhe = [
    `${formatarReais(rifa.valorBilheteCentavos)} o bilhete`,
    rifa.bilhetes === 1 ? '1 bilhete vendido' : `${rifa.bilhetes} bilhetes vendidos`,
    `total ${formatarReais(rifa.totalCentavos)}`,
  ].join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${rifa.nome}, ${detalhe}`}
      accessibilityHint="Abre as vendas da rifa"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      <Text style={styles.nome}>{rifa.nome}</Text>
      <Text style={texto.pequeno}>{detalhe}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  item: { minHeight: alvoToque, justifyContent: 'center', gap: espaco.xs, paddingVertical: espaco.md },
  itemPressionado: { backgroundColor: cores.superficie },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  separador: { height: 1, backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
