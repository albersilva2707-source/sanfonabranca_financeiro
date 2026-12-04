// Fechamento definitivo do rateio (só gestor). Mostra o resumo do que vai ser
// congelado e pede para digitar FECHAR. Depois de fechado, só informa: não há
// como reabrir (o banco também recusa).
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useCustosPorTipo, useResumoRateio, type CustoTipo } from '@/data/gastos';
import { useFecharRateio, useRateio, type Rateio } from '@/data/rateio';
import { confirmouFechamento, PALAVRA_FECHAR } from '@/lib/fechamento';
import { formatarDataLocal } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';
import { contarBrincantes } from '@/lib/tipo';

export default function FecharRateio() {
  const rateio = useRateio();

  if (rateio.isPending) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando" color={cores.primaria} />
      </Tela>
    );
  }
  if (rateio.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível ver a situação do rateio." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void rateio.refetch()} />
      </Tela>
    );
  }

  return (
    <Tela comCabecalho>
      {rateio.data.fechadoEm ? (
        <Fechado rateio={rateio.data} />
      ) : (
        <>
          <Resumo />
          <Confirmacao />
        </>
      )}
    </Tela>
  );
}

function Fechado({ rateio }: { rateio: Rateio }) {
  const quando = formatarDataLocal(new Date(rateio.fechadoEm!));
  const quem = rateio.fechadoPor ? ` por ${rateio.fechadoPor.nome}` : '';
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={texto.titulo}>
        Rateio fechado
      </Text>
      <Text style={texto.corpo}>{`Rateio fechado em ${quando}${quem}.`}</Text>
      <Text style={texto.corpo}>
        O valor do figurino de cada brincante está congelado. Gastos lançados agora entram como GASTO EXTRA e não mudam
        nenhum débito.
      </Text>
    </View>
  );
}

function Resumo() {
  const custos = useCustosPorTipo();
  const resumo = useResumoRateio();

  if (custos.isPending || resumo.isPending) {
    return <ActivityIndicator accessibilityLabel="Carregando resumo" color={cores.primaria} />;
  }
  if (custos.isError || resumo.isError) {
    return <MensagemErro texto="Não foi possível carregar o resumo. Volte e tente de novo." />;
  }

  const comBrincantes = custos.data.filter((c) => c.quantidade > 0);
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={texto.titulo}>
        Resumo do rateio
      </Text>
      {comBrincantes.map((c) => (
        <LinhaTipo key={c.tipoId} custo={c} />
      ))}
      <View style={styles.totais}>
        <Text style={texto.corpo}>{`Gastos rateados: ${formatarReais(resumo.data.totalRateadoCentavos)}`}</Text>
        <Text style={styles.total}>
          {`Total a cobrar dos brincantes: ${formatarReais(resumo.data.totalCobradoCentavos)}`}
        </Text>
      </View>
      {resumo.data.naoRateadoCentavos > 0 ? (
        <Text style={styles.aviso}>
          {`Atenção: ${formatarReais(resumo.data.naoRateadoCentavos)} em gastos não têm quem pague (tipo sem ` +
            'brincantes). Depois de fechar, esse valor não entra em débito nenhum.'}
        </Text>
      ) : null}
    </View>
  );
}

function LinhaTipo({ custo }: { custo: CustoTipo }) {
  const valor = formatarReais(custo.cobradoCentavos) + (custo.valorFixadoCentavos !== null ? ' (fixado)' : '');
  const total = formatarReais(custo.cobradoCentavos * custo.quantidade);
  return (
    <View style={styles.tipo}>
      <Text style={styles.nome}>{custo.nome}</Text>
      <Text style={texto.pequeno}>{`${contarBrincantes(custo.quantidade)} × ${valor} = ${total}`}</Text>
    </View>
  );
}

function Confirmacao() {
  const fechar = useFecharRateio();
  const [palavra, setPalavra] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function confirmar() {
    setErro(null);
    setEnviando(true);
    try {
      await fechar.mutateAsync();
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível fechar o rateio. Tente de novo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <View style={[styles.secao, styles.caixa]}>
      <Text style={styles.alerta}>
        Fechar é definitivo: o rateio não pode ser reaberto. O valor de cada figurino fica congelado, ninguém troca mais
        de figurino e os gastos lançados depois entram como GASTO EXTRA.
      </Text>
      <CampoTexto
        rotulo={`Digite ${PALAVRA_FECHAR} para confirmar`}
        value={palavra}
        onChangeText={setPalavra}
        autoCapitalize="characters"
        autoCorrect={false}
      />
      <MensagemErro texto={erro} />
      <Botao
        titulo="Fechar rateio"
        onPress={() => void confirmar()}
        desabilitado={!confirmouFechamento(palavra)}
        carregando={enviando}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  secao: { gap: espaco.sm },
  caixa: { padding: espaco.md, backgroundColor: cores.superficie },
  tipo: { gap: espaco.xs, paddingVertical: espaco.xs },
  nome: { fontSize: 16, fontWeight: '600', color: cores.texto },
  totais: { gap: espaco.xs, marginTop: espaco.sm },
  total: { fontSize: 18, fontWeight: '700', color: cores.texto },
  aviso: { fontSize: 14, color: cores.erro },
  alerta: { fontSize: 16, fontWeight: '600', color: cores.erro },
});
