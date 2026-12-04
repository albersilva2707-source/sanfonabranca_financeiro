// Gastos: lista do mais recente para o mais antigo, filtrada no servidor por
// categoria e figurino, de 50 em 50. Só o gestor vê o botão de lançar.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/Botao';
import { Filtro } from '@/components/Filtro';
import { ItemGasto } from '@/components/ItemGasto';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useGastos, type Situacao } from '@/data/gastos';
import { useTipos } from '@/data/tipos';
import type { Categoria } from '@/domain/tipos';
import { CATEGORIAS, ROTULO_CATEGORIA } from '@/lib/gasto';

const OPCOES_CATEGORIA = CATEGORIAS.map((c) => ({ valor: c, titulo: ROTULO_CATEGORIA[c] }));
const OPCOES_SITUACAO = [
  { valor: 'validos', titulo: 'Válidos' },
  { valor: 'estornados', titulo: 'Estornados' },
] as const satisfies readonly { valor: Situacao; titulo: string }[];

export default function Gastos() {
  const router = useRouter();
  const { pessoa } = useSessao();
  const gestor = pessoa?.papel === 'gestor';
  const [categoria, setCategoria] = useState<Categoria | undefined>(undefined);
  const [tipoId, setTipoId] = useState<string | undefined>(undefined);
  const [situacao, setSituacao] = useState<Situacao | undefined>(undefined);
  const tipos = useTipos();
  const consulta = useGastos({ categoria, tipoId, situacao });
  const gastos = consulta.data?.pages.flat() ?? [];
  const filtrando = categoria !== undefined || tipoId !== undefined || situacao !== undefined;

  return (
    <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
      <FlatList
        data={gastos}
        keyExtractor={(g) => g.id}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={
          <View style={styles.cabecalho}>
            {gestor ? <Botao titulo="Lançar gasto" onPress={() => router.push('/gastos/novo')} /> : null}
            <Filtro rotulo="Categoria" todos="Todas" opcoes={OPCOES_CATEGORIA} valor={categoria} onChange={setCategoria} />
            {tipos.data && tipos.data.length > 0 ? (
              <Filtro
                rotulo="Figurino"
                todos="Todos"
                opcoes={tipos.data.map((t) => ({ valor: t.id, titulo: t.nome }))}
                valor={tipoId}
                onChange={setTipoId}
              />
            ) : null}
            <Filtro rotulo="Situação" todos="Todos" opcoes={OPCOES_SITUACAO} valor={situacao} onChange={setSituacao} />
          </View>
        }
        renderItem={({ item }) => (
          <ItemGasto gasto={item} onPress={() => router.push({ pathname: '/gastos/[id]', params: { id: item.id } })} />
        )}
        ItemSeparatorComponent={() => <View style={styles.separador} />}
        ListEmptyComponent={<EstadoVazio consulta={consulta} filtrando={filtrando} />}
        onEndReached={() => {
          if (consulta.hasNextPage && !consulta.isFetchingNextPage) void consulta.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          consulta.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Carregando mais gastos" color={cores.primaria} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function EstadoVazio({ consulta, filtrando }: { consulta: ReturnType<typeof useGastos>; filtrando: boolean }) {
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando gastos" color={cores.primaria} style={styles.estado} />;
  }
  if (consulta.isError) {
    return (
      <View style={styles.estado} accessibilityRole="alert">
        <Text style={texto.corpo}>Não foi possível carregar os gastos.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <Text style={[texto.corpo, styles.estado]}>
      {filtrando ? 'Nenhum gasto com estes filtros.' : 'Nenhum gasto lançado ainda.'}
    </Text>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  lista: { padding: espaco.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  cabecalho: { gap: espaco.lg, marginBottom: espaco.lg },
  separador: { height: 1, backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
