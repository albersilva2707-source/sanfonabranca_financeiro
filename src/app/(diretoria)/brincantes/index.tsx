// Brincantes (Diretoria): lista com o saldo de cada um (view saldo_brincante), busca por
// nome no servidor e carregamento de 50 em 50. Toque abre o detalhe (parcelas e lançamentos).
import { useRouter } from 'expo-router';
import { memo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/Botao';
import { CampoTexto } from '@/components/CampoTexto';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { type BrincanteSaldo, useBrincantes } from '@/data/brincantes';
import { formatarReais } from '@/lib/money';
import { useValorAtrasado } from '@/lib/useValorAtrasado';

export default function Brincantes() {
  const router = useRouter();
  const [busca, setBusca] = useState('');
  const termo = useValorAtrasado(busca);
  const consulta = useBrincantes(termo);
  const brincantes = consulta.data?.pages.flat() ?? [];

  return (
    <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
      <FlatList
        testID="lista-brincantes"
        data={brincantes}
        keyExtractor={(b) => b.pessoaId}
        contentContainerStyle={styles.lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.cabecalho}>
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
          <ItemBrincante
            brincante={item}
            onPress={() => router.push({ pathname: '/brincantes/[id]', params: { id: item.pessoaId } })}
          />
        )}
        ItemSeparatorComponent={Separador}
        ListEmptyComponent={<EstadoVazio consulta={consulta} termo={termo} />}
        onEndReached={() => {
          if (consulta.hasNextPage && !consulta.isFetchingNextPage) void consulta.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          consulta.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Carregando mais brincantes" color={cores.primaria} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function Separador() {
  return <View style={styles.separador} />;
}

/** "falta R$ 90,00", "quitado, R$ 10,00 a favor", "isento". */
function situacao(b: BrincanteSaldo): string {
  if (b.isento) return 'isento';
  if (b.restanteCentavos > 0) return `falta ${formatarReais(b.restanteCentavos)}`;
  if (b.creditoAFavorCentavos > 0) return `quitado, ${formatarReais(b.creditoAFavorCentavos)} a favor`;
  return 'quitado';
}

const ItemBrincante = memo(function ItemBrincante({
  brincante: b,
  onPress,
}: {
  brincante: BrincanteSaldo;
  onPress: () => void;
}) {
  const texto = situacao(b);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[b.nome, b.ativo ? null : 'inativo', texto].filter(Boolean).join(', ')}
      accessibilityHint="Abre as parcelas e os lançamentos"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      <View style={styles.itemTextos}>
        <Text style={styles.nome}>{b.nome}</Text>
        {b.ativo ? null : <Text style={styles.marca}>INATIVO</Text>}
      </View>
      <Text style={b.restanteCentavos > 0 && !b.isento ? styles.falta : styles.ok}>{texto}</Text>
    </Pressable>
  );
});

function EstadoVazio({ consulta, termo }: { consulta: ReturnType<typeof useBrincantes>; termo: string }) {
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando brincantes" color={cores.primaria} style={styles.estado} />;
  }
  if (consulta.isError) {
    return (
      <View style={styles.estado} accessibilityRole="alert">
        <Text style={texto.corpo}>Não foi possível carregar os brincantes.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <Text style={[texto.corpo, styles.estado]}>
      {termo.trim()
        ? `Ninguém encontrado com "${termo.trim()}".`
        : 'Ninguém com figurino ou lançamento ainda. Atribua os figurinos em Usuários e papéis.'}
    </Text>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  lista: { padding: espaco.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  cabecalho: { marginBottom: espaco.lg },
  item: {
    minHeight: alvoToque,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    paddingVertical: espaco.md,
  },
  itemPressionado: { backgroundColor: cores.superficie },
  itemTextos: { flex: 1, gap: espaco.xs },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
  falta: { fontSize: 14, fontWeight: '600', color: cores.texto },
  ok: { fontSize: 14, color: cores.textoSecundario },
  separador: { height: 1, backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
