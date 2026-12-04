// Tipos de figurino. Diretoria vê; gestor também cria e edita.
// O custo de cada tipo (gastos e rateio) entra na T7.
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useTipos, type Tipo } from '@/data/tipos';
import { textoValorTipo } from '@/lib/tipo';

export default function Figurinos() {
  const router = useRouter();
  const { pessoa } = useSessao();
  const gestor = pessoa?.papel === 'gestor';
  const consulta = useTipos();

  return (
    <Tela comCabecalho>
      {gestor ? <Botao titulo="Novo tipo" onPress={() => router.push('/figurinos/editar')} /> : null}
      {consulta.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando tipos" color={cores.primaria} />
      ) : consulta.isError ? (
        <View accessibilityRole="alert" style={styles.estado}>
          <Text style={texto.corpo}>Não foi possível carregar os tipos.</Text>
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
        </View>
      ) : consulta.data.length === 0 ? (
        <Text style={[texto.corpo, styles.estado]}>
          {gestor
            ? 'Nenhum tipo cadastrado. Cadastre os tipos de figurino (ex.: Dama, Cavalheiro, Noiva).'
            : 'Nenhum tipo cadastrado ainda.'}
        </Text>
      ) : (
        <View>
          {consulta.data.map((tipo, i) => (
            <View key={tipo.id}>
              {i > 0 ? <View style={styles.separador} /> : null}
              <ItemTipo
                tipo={tipo}
                onPress={
                  gestor ? () => router.push({ pathname: '/figurinos/editar', params: { id: tipo.id } }) : undefined
                }
              />
            </View>
          ))}
        </View>
      )}
    </Tela>
  );
}

function ItemTipo({ tipo, onPress }: { tipo: Tipo; onPress?: () => void }) {
  const valor = textoValorTipo(tipo.valorFixadoCentavos);
  const conteudo = (
    <>
      <Text style={styles.nome}>{tipo.nome}</Text>
      <Text style={texto.pequeno}>{valor}</Text>
    </>
  );
  if (!onPress) return <View style={styles.item}>{conteudo}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${tipo.nome}, ${valor}`}
      accessibilityHint="Abre para editar o tipo"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      {conteudo}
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
