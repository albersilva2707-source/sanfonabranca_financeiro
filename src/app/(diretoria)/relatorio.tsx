// Relatório de gastos (Diretoria): total por categoria, total rateado, sobra de
// arredondamento, GASTOS EXTRAS (total e lista) e total geral. Depois do fechamento,
// mostra o rateio congelado; gasto do rateio estornado depois aparece em linha à parte.
import { useRouter } from 'expo-router';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AvisoRateioFechado } from '@/components/AvisoRateioFechado';
import { Botao } from '@/components/Botao';
import { ItemGasto } from '@/components/ItemGasto';
import { cores, espaco, texto } from '@/components/tema';
import { useGastos } from '@/data/gastos';
import { useRateio } from '@/data/rateio';
import { useRelatorio } from '@/data/relatorio';
import { formatarReais } from '@/lib/money';
import type { Relatorio as DadosRelatorio } from '@/lib/relatorio';

export default function Relatorio() {
  const router = useRouter();
  const relatorio = useRelatorio();
  const extras = useGastos({ extra: true, situacao: 'validos' });
  const listaExtras = extras.data?.pages.flat() ?? [];

  if (relatorio.isError) {
    return (
      <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
        <View accessibilityRole="alert" style={styles.estado}>
          <Text style={texto.corpo}>Não foi possível carregar o relatório.</Text>
          <Botao titulo="Tentar de novo" variante="link" onPress={relatorio.refetch} />
        </View>
      </SafeAreaView>
    );
  }
  if (!relatorio.data) {
    return (
      <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
        <ActivityIndicator accessibilityLabel="Carregando relatório" color={cores.primaria} style={styles.estado} />
      </SafeAreaView>
    );
  }

  const dados = relatorio.data;
  return (
    <SafeAreaView style={styles.area} edges={['left', 'right', 'bottom']}>
      <FlatList
        data={listaExtras}
        keyExtractor={(g) => g.id}
        contentContainerStyle={styles.lista}
        ListHeaderComponent={<Resumo dados={dados} />}
        renderItem={({ item }) => (
          <ItemGasto gasto={item} onPress={() => router.push({ pathname: '/gastos/[id]', params: { id: item.id } })} />
        )}
        ItemSeparatorComponent={() => <View style={styles.separador} />}
        ListEmptyComponent={<ExtrasVazio consulta={extras} />}
        onEndReached={() => {
          if (extras.hasNextPage && !extras.isFetchingNextPage) void extras.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        ListFooterComponent={
          extras.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel="Carregando mais gastos extras" color={cores.primaria} />
          ) : undefined
        }
      />
    </SafeAreaView>
  );
}

function Resumo({ dados }: { dados: DadosRelatorio }) {
  const estornado = dados.estornadoAposFechamento;
  return (
    <View style={styles.cabecalho}>
      <AvisoRateioFechado texto="Gastos lançados depois do fechamento aparecem em GASTOS EXTRAS e não mudam os débitos." />
      <Linha rotulo="Total geral" valor={dados.totalGeralCentavos} destaque />

      <Text accessibilityRole="header" style={styles.secao}>
        Gastos do rateio
      </Text>
      <View>
        {dados.categorias.map((c) => (
          <Linha key={c.categoria} rotulo={c.rotulo} detalhe={contarGastos(c.quantidade)} valor={c.totalCentavos} />
        ))}
        <Linha rotulo="Total rateado" valor={dados.totalRateadoCentavos} destaque />
        <Linha rotulo="Sobra de arredondamento" valor={dados.sobraArredondamentoCentavos} />
        {estornado.totalCentavos > 0 ? (
          <Linha
            rotulo="Estornado depois do fechamento"
            detalhe={contarGastos(estornado.quantidade)}
            valor={estornado.totalCentavos}
            negativo
          />
        ) : null}
      </View>
      <Text style={texto.pequeno}>
        A sobra de arredondamento é o que fica no caixa porque cada parte do rateio é arredondada para cima.
      </Text>
      {estornado.totalCentavos > 0 ? (
        <Text style={texto.pequeno}>
          O estornado depois do fechamento já estava nos débitos, que não mudam: o valor fica no caixa e sai do total
          geral.
        </Text>
      ) : null}
      {dados.naoRateadoCentavos > 0 ? (
        <Text style={styles.aviso}>
          Atenção: {formatarReais(dados.naoRateadoCentavos)} ainda não têm quem pague (tipo sem brincantes ou ninguém
          com figurino).
        </Text>
      ) : null}

      <Text accessibilityRole="header" style={styles.secao}>
        GASTOS EXTRAS
      </Text>
      <Linha
        rotulo="Total de gastos extras"
        detalhe={contarGastos(dados.quantidadeExtras)}
        valor={dados.totalExtrasCentavos}
        destaque
      />
    </View>
  );
}

/** Uma linha "rótulo ... R$ valor", lida pelo leitor de tela como uma frase só. */
function Linha({
  rotulo,
  detalhe,
  valor,
  destaque = false,
  negativo = false,
}: {
  rotulo: string;
  detalhe?: string;
  valor: number;
  destaque?: boolean;
  /** Valor que sai do total: mostrado com sinal de menos. */
  negativo?: boolean;
}) {
  const reais = `${negativo ? '−' : ''}${formatarReais(valor)}`;
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${detalhe ? `${detalhe}, ` : ''}${reais}`} style={styles.linha}>
      <View style={styles.textos}>
        <Text style={destaque ? styles.rotuloDestaque : texto.corpo}>{rotulo}</Text>
        {detalhe ? <Text style={texto.pequeno}>{detalhe}</Text> : null}
      </View>
      <Text style={destaque ? styles.rotuloDestaque : texto.corpo}>{reais}</Text>
    </View>
  );
}

function ExtrasVazio({ consulta }: { consulta: ReturnType<typeof useGastos> }) {
  const rateio = useRateio();
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando gastos extras" color={cores.primaria} />;
  }
  if (consulta.isError) {
    return (
      <View accessibilityRole="alert">
        <Text style={texto.corpo}>Não foi possível carregar os gastos extras.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <View style={styles.vazio}>
      <Text style={texto.corpo}>Nenhum gasto extra.</Text>
      {rateio.data && !rateio.data.fechadoEm ? (
        <Text style={texto.pequeno}>
          Gastos extras são os lançados depois do fechamento do rateio. Enquanto ele está aberto, todo gasto entra no
          rateio.
        </Text>
      ) : null}
    </View>
  );
}

function contarGastos(n: number): string {
  if (n === 0) return 'nenhum gasto';
  return n === 1 ? '1 gasto' : `${n} gastos`;
}

const styles = StyleSheet.create({
  area: { flex: 1, backgroundColor: cores.fundo },
  lista: {
    padding: espaco.lg,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  cabecalho: { gap: espaco.md, marginBottom: espaco.md },
  secao: {
    fontSize: 18,
    fontWeight: '700',
    color: cores.texto,
    marginTop: espaco.md,
  },
  linha: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco.md,
    paddingVertical: espaco.sm,
    borderBottomWidth: 1,
    borderBottomColor: cores.superficie,
  },
  textos: { flex: 1, gap: espaco.xs },
  rotuloDestaque: { fontSize: 16, fontWeight: '700', color: cores.texto },
  aviso: { fontSize: 14, color: cores.erro },
  separador: { height: 1, backgroundColor: cores.superficie },
  vazio: { gap: espaco.xs },
  estado: { marginTop: espaco.xl, alignItems: 'center', padding: espaco.lg },
});
