// Detalhe de um tipo de figurino: de onde vem o custo de cada um, quem usa e os gastos.
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { MensagemErro } from '@/components/CampoTexto';
import { ItemGasto } from '@/components/ItemGasto';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useBrincantesDoTipo, useCustoDoTipo, useGastos, type CustoTipo } from '@/data/gastos';
import { formatarReais } from '@/lib/money';
import { contarBrincantes } from '@/lib/tipo';

export default function DetalheTipo() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { pessoa } = useSessao();
  const custo = useCustoDoTipo(id);

  if (custo.isPending) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando" color={cores.primaria} />
      </Tela>
    );
  }
  if (custo.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar este figurino." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void custo.refetch()} />
      </Tela>
    );
  }

  return (
    <Tela comCabecalho>
      <Stack.Screen options={{ title: custo.data.nome }} />
      <Custo custo={custo.data} />
      {pessoa?.papel === 'gestor' ? (
        <Botao
          titulo="Editar tipo"
          variante="link"
          onPress={() => router.push({ pathname: '/figurinos/editar', params: { id } })}
        />
      ) : null}
      <Brincantes tipoId={id} quantidade={custo.data.quantidade} />
      <GastosDoTipo tipoId={id} />
    </Tela>
  );
}

function Linha({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <View style={styles.linha}>
      <Text style={[texto.corpo, styles.rotulo]}>{rotulo}</Text>
      <Text style={[styles.valor, destaque && styles.destaque]}>{valor}</Text>
    </View>
  );
}

function Custo({ custo }: { custo: CustoTipo }) {
  const fixado = custo.valorFixadoCentavos !== null;
  const diferenca = custo.diferencaCentavos;
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={styles.titulo}>
        Custo de cada um
      </Text>
      <Text style={texto.pequeno}>
        {formatarReais(custo.materiaisCentavos)} ÷ {contarBrincantes(custo.quantidade)}
      </Text>
      <Linha rotulo="Materiais deste figurino" valor={formatarReais(custo.parteMaterialCentavos)} />
      <Linha rotulo="Parte das despesas gerais" valor={formatarReais(custo.parteGeralCentavos)} />
      <Linha rotulo="Custo calculado" valor={formatarReais(custo.calculadoCentavos)} />
      <Linha
        rotulo="Valor cobrado"
        valor={fixado ? `${formatarReais(custo.cobradoCentavos)} (fixado)` : formatarReais(custo.cobradoCentavos)}
        destaque
      />
      {fixado && diferenca !== 0 ? (
        <Text style={texto.pequeno}>
          Diferença para o calculado: {formatarReais(Math.abs(diferenca))} {diferenca > 0 ? 'a mais' : 'a menos'}
        </Text>
      ) : null}
      {custo.quantidade === 0 ? (
        <Text style={styles.aviso}>Ninguém usa este figurino ainda: os materiais dele não estão sendo cobrados.</Text>
      ) : null}
    </View>
  );
}

function Brincantes({ tipoId, quantidade }: { tipoId: string; quantidade: number }) {
  const router = useRouter();
  const consulta = useBrincantesDoTipo(tipoId);
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={styles.titulo}>
        Quem usa ({quantidade})
      </Text>
      {consulta.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando brincantes" color={cores.primaria} />
      ) : consulta.isError ? (
        <MensagemErro texto="Não foi possível carregar os brincantes." />
      ) : consulta.data.length === 0 ? (
        <Text style={texto.pequeno}>Ninguém com este figurino.</Text>
      ) : (
        consulta.data.map((b) => (
          <Pressable
            key={b.id}
            accessibilityRole="button"
            accessibilityHint="Abre o figurino e as parcelas"
            onPress={() => router.push({ pathname: '/brincantes/[id]', params: { id: b.id } })}
            style={({ pressed }) => [styles.brincante, pressed && styles.pressionado]}
          >
            <Text style={texto.corpo}>{b.ativo ? b.nome : `${b.nome} (inativo)`}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

function GastosDoTipo({ tipoId }: { tipoId: string }) {
  const router = useRouter();
  const consulta = useGastos({ tipoId });
  const gastos = consulta.data?.pages[0] ?? [];
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={styles.titulo}>
        Gastos ligados a este figurino
      </Text>
      <Text style={texto.pequeno}>Só os de material entram no custo; os outros são despesas gerais.</Text>
      {consulta.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando gastos" color={cores.primaria} />
      ) : consulta.isError ? (
        <MensagemErro texto="Não foi possível carregar os gastos." />
      ) : gastos.length === 0 ? (
        <Text style={texto.pequeno}>Nenhum gasto lançado para este figurino.</Text>
      ) : (
        gastos.map((g) => (
          <ItemGasto
            key={g.id}
            gasto={g}
            onPress={() => router.push({ pathname: '/gastos/[id]', params: { id: g.id } })}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  secao: { gap: espaco.sm },
  titulo: { fontSize: 18, fontWeight: '700', color: cores.texto },
  linha: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco.md },
  rotulo: { flex: 1 },
  valor: { fontSize: 16, color: cores.texto },
  destaque: { fontWeight: '700' },
  aviso: { fontSize: 14, color: cores.erro },
  brincante: { minHeight: alvoToque, justifyContent: 'center' },
  pressionado: { backgroundColor: cores.superficie },
});
