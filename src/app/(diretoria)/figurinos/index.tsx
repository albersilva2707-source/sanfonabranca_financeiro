// Figurinos: custo de cada tipo (views custo_por_tipo e resumo_rateio, que
// recalculam a cada gasto lançado e ficam congeladas depois do fechamento). Diretoria vê; gestor também cria tipos.
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { AvisoRateioFechado } from '@/components/AvisoRateioFechado';
import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useCustosPorTipo, useResumoRateio, type CustoTipo, type ResumoRateio } from '@/data/gastos';
import { formatarReais } from '@/lib/money';
import { contarBrincantes } from '@/lib/tipo';

export default function Figurinos() {
  const router = useRouter();
  const { pessoa } = useSessao();
  const gestor = pessoa?.papel === 'gestor';
  const custos = useCustosPorTipo();
  const resumo = useResumoRateio();

  return (
    <Tela comCabecalho>
      <AvisoRateioFechado texto="Os valores abaixo estão congelados desde o fechamento: são os débitos de cada brincante. Gastos lançados depois aparecem como GASTOS EXTRAS no relatório." />
      {resumo.data ? <Resumo resumo={resumo.data} /> : null}
      {gestor ? <Botao titulo="Novo tipo" onPress={() => router.push('/figurinos/editar')} /> : null}
      {custos.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando figurinos" color={cores.primaria} />
      ) : custos.isError ? (
        <View accessibilityRole="alert" style={styles.estado}>
          <Text style={texto.corpo}>Não foi possível carregar os figurinos.</Text>
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void custos.refetch()} />
        </View>
      ) : custos.data.length === 0 ? (
        <Text style={[texto.corpo, styles.estado]}>
          {gestor
            ? 'Nenhum tipo cadastrado. Cadastre os tipos de figurino (ex.: Dama, Cavalheiro, Noiva).'
            : 'Nenhum tipo cadastrado ainda.'}
        </Text>
      ) : (
        <View>
          {custos.data.map((custo, i) => (
            <View key={custo.tipoId}>
              {i > 0 ? <View style={styles.separador} /> : null}
              <ItemTipo
                custo={custo}
                onPress={() => router.push({ pathname: '/figurinos/[id]', params: { id: custo.tipoId } })}
              />
            </View>
          ))}
        </View>
      )}
    </Tela>
  );
}

function Resumo({ resumo }: { resumo: ResumoRateio }) {
  return (
    <View style={styles.resumo}>
      <Text style={styles.resumoTitulo}>{contarBrincantes(resumo.totalBrincantes)} com figurino</Text>
      <Text style={texto.pequeno}>
        Despesas gerais: {formatarReais(resumo.despesasGeraisCentavos)} ({formatarReais(resumo.parteGeralCentavos)} para
        cada um)
      </Text>
      {resumo.naoRateadoCentavos > 0 ? (
        <Text style={styles.aviso}>
          Atenção: {formatarReais(resumo.naoRateadoCentavos)} em gastos ainda não têm quem pague (tipo sem brincantes ou
          ninguém com figurino).
        </Text>
      ) : null}
    </View>
  );
}

function ItemTipo({ custo, onPress }: { custo: CustoTipo; onPress: () => void }) {
  const partes = [contarBrincantes(custo.quantidade), `custo ${formatarReais(custo.calculadoCentavos)}`];
  if (custo.valorFixadoCentavos !== null) partes.push(`cobrado ${formatarReais(custo.cobradoCentavos)} (fixado)`);
  const detalhe = partes.join(' · ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${custo.nome}, ${detalhe}`}
      accessibilityHint="Abre o detalhe do custo"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.itemPressionado]}
    >
      <Text style={styles.nome}>{custo.nome}</Text>
      <Text style={texto.pequeno}>{detalhe}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  resumo: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  resumoTitulo: { fontSize: 16, fontWeight: '600', color: cores.texto },
  aviso: { fontSize: 14, color: cores.erro },
  item: { minHeight: alvoToque, justifyContent: 'center', gap: espaco.xs, paddingVertical: espaco.md },
  itemPressionado: { backgroundColor: cores.superficie },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  separador: { height: 1, backgroundColor: cores.superficie },
  estado: { marginTop: espaco.xl, alignItems: 'center', textAlign: 'center' },
});
