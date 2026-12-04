// Lista de pessoas (só gestor): busca por nome no servidor e carrega de 50 em 50.
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/Botao';
import { CampoTexto } from '@/components/CampoTexto';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { usePessoas, type PessoaResumo } from '@/data/pessoas';
import { ROTULO_PAPEL } from '@/lib/pessoa';

/** Espera a pessoa parar de digitar antes de buscar no servidor. */
function useValorAtrasado(valor: string, ms = 300): string {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}

export default function Usuarios() {
  const router = useRouter();
  const [busca, setBusca] = useState('');
  const termo = useValorAtrasado(busca);
  const consulta = usePessoas(termo);
  const pessoas = consulta.data?.pages.flat() ?? [];

  return (
    <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
      <FlatList
        data={pessoas}
        keyExtractor={(p) => p.id}
        contentContainerStyle={styles.lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.cabecalho}>
            <Botao titulo="Cadastrar pessoa" onPress={() => router.push('/usuarios/nova')} />
            <CampoTexto
              rotulo="Buscar por nome"
              value={busca}
              onChangeText={setBusca}
              placeholder="Ex.: Maria"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
        }
        renderItem={({ item }) => (
          <ItemPessoa pessoa={item} onPress={() => router.push(`/usuarios/${item.id}`)} />
        )}
        ItemSeparatorComponent={() => <View style={styles.separador} />}
        ListEmptyComponent={<EstadoVazio consulta={consulta} termo={termo} />}
        onEndReached={() => {
          if (consulta.hasNextPage && !consulta.isFetchingNextPage) void consulta.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          consulta.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Carregando mais pessoas" color={cores.primaria} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function ItemPessoa({ pessoa, onPress }: { pessoa: PessoaResumo; onPress: () => void }) {
  const papel = ROTULO_PAPEL[pessoa.papel];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pessoa.nome}, ${papel}${pessoa.ativo ? '' : ', inativo'}`}
      accessibilityHint="Abre para mudar o papel e o figurino"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      <View style={styles.itemTextos}>
        <Text style={styles.nome}>{pessoa.nome}</Text>
        <Text style={texto.pequeno}>{pessoa.email}</Text>
      </View>
      <View style={styles.itemPapel}>
        <Text style={styles.papel}>{papel}</Text>
        {pessoa.ativo ? null : <Text style={texto.pequeno}>Inativo</Text>}
      </View>
    </Pressable>
  );
}

function EstadoVazio({ consulta, termo }: { consulta: ReturnType<typeof usePessoas>; termo: string }) {
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando pessoas" color={cores.primaria} style={styles.estado} />;
  }
  if (consulta.isError) {
    return (
      <View style={styles.estado} accessibilityRole="alert">
        <Text style={texto.corpo}>Não foi possível carregar a lista.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <Text style={[texto.corpo, styles.estado]}>
      {termo.trim() ? `Ninguém encontrado com "${termo.trim()}".` : 'Ninguém cadastrado ainda.'}
    </Text>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  lista: { padding: espaco.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  cabecalho: { gap: espaco.lg, marginBottom: espaco.lg },
  item: {
    minHeight: alvoToque,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    paddingVertical: espaco.md,
  },
  itemPressionado: { backgroundColor: cores.superficie },
  itemTextos: { flex: 1, gap: espaco.xs },
  itemPapel: { alignItems: 'flex-end' },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  papel: { fontSize: 14, fontWeight: '600', color: cores.texto },
  separador: { height: 1, backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
