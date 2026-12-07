// Painel da Diretoria: total gasto (do relatório, para bater com ele), arrecadado, a
// receber, abatimentos e crédito a favor (somados dos saldos: view painel_totais),
// inadimplentes de hoje (função inadimplentes) e o status do rateio. Gestor também
// lança e administra; a Diretoria (consulta) só vê.
import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { type Inadimplente, type TotaisPainel, useInadimplentes, useTotaisPainel } from '@/data/painel';
import { useRateio } from '@/data/rateio';
import { useRelatorio } from '@/data/relatorio';
import { formatarData, formatarDataLocal } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';
import { hojeIso } from '@/lib/parcela';
import { useEhGestor } from '@/lib/useEhGestor';

export default function Painel() {
  const router = useRouter();
  const { pessoa, sair } = useSessao();
  const rateio = useRateio();
  const gestor = useEhGestor();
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

      <Numeros />
      <Inadimplentes onAbrir={(id) => router.push({ pathname: '/brincantes/[id]', params: { id } })} />

      <Text accessibilityRole="header" style={styles.secao}>
        Telas
      </Text>
      <Botao titulo="Brincantes" onPress={() => router.push('/brincantes')} />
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

function Numeros() {
  const totais = useTotaisPainel();
  const relatorio = useRelatorio();
  if (totais.isError || relatorio.isError) {
    return (
      <View accessibilityRole="alert" style={styles.bloco}>
        <Text style={texto.corpo}>Não foi possível carregar os números do painel.</Text>
        <Botao
          titulo="Tentar de novo"
          variante="link"
          onPress={() => {
            if (totais.isError) void totais.refetch();
            if (relatorio.isError) relatorio.refetch();
          }}
        />
      </View>
    );
  }
  if (totais.isPending || relatorio.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando os números do painel" color={cores.primaria} />;
  }
  const t: TotaisPainel = totais.data ?? {
    brincantes: 0,
    arrecadadoCentavos: 0,
    abatimentosCentavos: 0,
    aReceberCentavos: 0,
    creditoAFavorCentavos: 0,
  };
  return (
    <View style={styles.cartao}>
      <LinhaValor rotulo="Total gasto" valor={relatorio.data?.totalGeralCentavos ?? 0} />
      <LinhaValor rotulo="Arrecadado" valor={t.arrecadadoCentavos} />
      <LinhaValor rotulo="A receber" valor={t.aReceberCentavos} destaque />
      <LinhaValor rotulo="Rifas, ajuda braçal e isenções" valor={t.abatimentosCentavos} />
      {t.creditoAFavorCentavos > 0 ? <LinhaValor rotulo="Crédito a favor" valor={t.creditoAFavorCentavos} /> : null}
      <Text style={texto.pequeno}>
        {t.brincantes === 1 ? '1 brincante com figurino' : `${t.brincantes} brincantes com figurino`}
      </Text>
    </View>
  );
}

function Inadimplentes({ onAbrir }: { onAbrir: (id: string) => void }) {
  const consulta = useInadimplentes(hojeIso());
  if (consulta.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando inadimplentes" color={cores.primaria} />;
  }
  if (consulta.isError) {
    return (
      <View accessibilityRole="alert" style={styles.bloco}>
        <Text style={texto.corpo}>Não foi possível carregar os inadimplentes.</Text>
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </View>
    );
  }
  return (
    <View style={styles.bloco}>
      <Text accessibilityRole="header" style={styles.secao}>
        Inadimplentes ({consulta.data.length})
      </Text>
      {consulta.data.length === 0 ? (
        <Text style={texto.pequeno}>Ninguém com parcela atrasada.</Text>
      ) : (
        consulta.data.map((i) => <ItemInadimplente key={i.pessoaId} item={i} onPress={() => onAbrir(i.pessoaId)} />)
      )}
    </View>
  );
}

function ItemInadimplente({ item, onPress }: { item: Inadimplente; onPress: () => void }) {
  const nome = item.ativo ? item.nome : `${item.nome} (inativo)`;
  const detalhe = `Atrasado desde ${formatarData(item.atrasadaDesde)} · falta ${formatarReais(item.restanteCentavos)}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${nome}. ${detalhe}`}
      accessibilityHint="Abre o brincante"
      onPress={onPress}
      style={({ pressed }) => [styles.item, pressed && styles.pressionado]}
    >
      <Text style={styles.nome}>{nome}</Text>
      <Text style={styles.atraso}>{detalhe}</Text>
    </Pressable>
  );
}

function LinhaValor({ rotulo, valor, destaque = false }: { rotulo: string; valor: number; destaque?: boolean }) {
  const reais = formatarReais(valor);
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${reais}`} style={styles.linha}>
      <Text style={[styles.rotulo, destaque ? styles.destaque : texto.corpo]}>{rotulo}</Text>
      <Text style={destaque ? styles.destaque : texto.corpo}>{reais}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cartao: { gap: espaco.sm, padding: espaco.lg, backgroundColor: cores.superficie },
  bloco: { gap: espaco.sm },
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  rotulo: { flex: 1 },
  destaque: { fontSize: 16, fontWeight: '700', color: cores.texto },
  item: {
    minHeight: alvoToque,
    justifyContent: 'center',
    gap: espaco.xs,
    paddingVertical: espaco.sm,
    borderBottomWidth: 1,
    borderBottomColor: cores.superficie,
  },
  pressionado: { backgroundColor: cores.superficie },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  atraso: { fontSize: 14, fontWeight: '700', color: cores.erro },
});
