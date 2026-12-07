// Histórico (todos com sessão): lançamentos do mais recente para o mais antigo, com quem
// lançou, a data e o estorno ligado ao original. A Diretoria vê todos e filtra por
// brincante; o brincante vê só os seus (a consulta vai com o próprio id e a RLS garante).
// Os dois filtram por tipo e período. Carrega aos poucos (view historico_lancamentos).
import { useLocalSearchParams } from 'expo-router';
import { memo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Botao } from '@/components/Botao';
import { CampoTexto } from '@/components/CampoTexto';
import { Filtro } from '@/components/Filtro';
import { ItemLancamento } from '@/components/ItemLancamento';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { type FiltrosHistorico, type ItemHistorico, useHistorico } from '@/data/historico';
import { usePessoas } from '@/data/pessoas';
import type { TipoLancamento } from '@/domain/tipos';
import { type Periodo, PERIODOS, textoRifa, textoVinculo, TIPOS_FILTRO } from '@/lib/historico';

type PessoaFiltro = { id: string; nome: string } | null;

export default function Historico() {
  const { pessoa: usuario, area } = useSessao();
  const parametros = useLocalSearchParams<{ pessoa?: string; nome?: string }>();
  const brincante = area === 'brincante';
  const [pessoaFiltro, setPessoaFiltro] = useState<PessoaFiltro>(
    !brincante && parametros.pessoa ? { id: parametros.pessoa, nome: parametros.nome ?? '' } : null,
  );
  const [tipo, setTipo] = useState<TipoLancamento | undefined>();
  const [periodo, setPeriodo] = useState<Periodo | undefined>();

  // o brincante sempre pede os próprios; a RLS barraria os de outra pessoa de qualquer forma
  const pessoaId = brincante ? usuario?.id : pessoaFiltro?.id;
  const filtros: FiltrosHistorico = {
    ...(pessoaId ? { pessoaId } : {}),
    ...(tipo ? { tipo } : {}),
    ...(periodo ? { periodo } : {}),
  };
  const consulta = useHistorico(filtros);
  const itens = consulta.data?.pages.flat() ?? [];
  const mostrarPessoa = !brincante && !pessoaFiltro;

  return (
    <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
      <FlatList
        testID="lista-historico"
        data={itens}
        keyExtractor={(l) => l.id}
        contentContainerStyle={styles.lista}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.cabecalho}>
            {brincante ? null : <FiltroPessoa escolhida={pessoaFiltro} onEscolher={setPessoaFiltro} />}
            <Filtro rotulo="Tipo" todos="Todos os tipos" opcoes={TIPOS_FILTRO} valor={tipo} onChange={setTipo} />
            <Filtro rotulo="Período" todos="Tudo" opcoes={PERIODOS} valor={periodo} onChange={setPeriodo} />
          </View>
        }
        renderItem={({ item }) => <Item item={item} mostrarPessoa={mostrarPessoa} />}
        ListEmptyComponent={<EstadoVazio consulta={consulta} filtrado={Boolean(tipo || periodo || pessoaFiltro)} />}
        onEndReached={() => {
          if (consulta.hasNextPage && !consulta.isFetchingNextPage) void consulta.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          consulta.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Carregando mais lançamentos" color={cores.primaria} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

const Item = memo(function Item({ item, mostrarPessoa }: { item: ItemHistorico; mostrarPessoa: boolean }) {
  return (
    <ItemLancamento
      lancamento={{ ...item, criadoPor: item.autorNome ? { nome: item.autorNome } : null }}
      estornado={Boolean(item.estornoId)}
      extras={[mostrarPessoa ? item.pessoaNome : null, textoRifa(item), textoVinculo(item)]}
    />
  );
});

function FiltroPessoa({ escolhida, onEscolher }: { escolhida: PessoaFiltro; onEscolher: (p: PessoaFiltro) => void }) {
  const [busca, setBusca] = useState('');
  const consulta = usePessoas(busca);
  if (escolhida) {
    return (
      <View style={styles.escolhida}>
        <Text style={styles.nome}>Brincante: {escolhida.nome}</Text>
        <Botao titulo="Ver todos os brincantes" variante="link" onPress={() => onEscolher(null)} />
      </View>
    );
  }
  const achadas = busca.trim() ? (consulta.data?.pages.flat() ?? []) : [];
  return (
    <View style={styles.busca}>
      <CampoTexto
        rotulo="Filtrar por brincante"
        value={busca}
        onChangeText={setBusca}
        placeholder="Buscar pelo nome"
        autoCorrect={false}
      />
      {achadas.map((p) => {
        const nome = p.ativo ? p.nome : `${p.nome} (inativo)`;
        return (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`Ver só ${nome}`}
            onPress={() => {
              onEscolher({ id: p.id, nome: p.nome });
              setBusca('');
            }}
            style={({ pressed }) => [styles.achada, pressed && styles.pressionado]}
          >
            <Text style={texto.corpo}>{nome}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function EstadoVazio({ consulta, filtrado }: { consulta: ReturnType<typeof useHistorico>; filtrado: boolean }) {
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando o histórico" color={cores.primaria} style={styles.estado} />;
  }
  if (consulta.isError) {
    return (
      <View style={styles.estado} accessibilityRole="alert">
        <Text style={texto.corpo}>Não foi possível carregar o histórico.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <Text style={[texto.corpo, styles.estado]}>
      {filtrado ? 'Nenhum lançamento com esses filtros.' : 'Nenhum lançamento ainda.'}
    </Text>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  lista: { padding: espaco.lg, width: '100%', maxWidth: 640, alignSelf: 'center' },
  cabecalho: { gap: espaco.lg, marginBottom: espaco.lg },
  busca: { gap: espaco.sm },
  escolhida: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  achada: { minHeight: alvoToque, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: cores.superficie },
  pressionado: { backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
