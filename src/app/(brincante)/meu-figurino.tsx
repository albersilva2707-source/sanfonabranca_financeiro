// Meu figurino (brincante): tipo e valor do figurino, quanto já pagou, quanto falta,
// crédito a favor e as próximas parcelas. Lê as mesmas fontes do detalhe do brincante
// na Diretoria (saldo_brincante, parcelas, distribuirNasParcelas), só que da própria
// pessoa (a RLS garante). Com o rateio aberto, o valor é provisório.
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { ItemParcela } from '@/components/ItemParcela';
import { ProgressoPagamento } from '@/components/ProgressoPagamento';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useSaldo } from '@/data/lancamentos';
import { useFigurinoDaPessoa, useParcelas } from '@/data/parcelas';
import { useRateio } from '@/data/rateio';
import { distribuirNasParcelas } from '@/domain/parcelas';
import type { Parcela, Saldo } from '@/domain/tipos';
import { formatarReais } from '@/lib/money';
import { hojeIso } from '@/lib/parcela';

const PROXIMAS = 3;

export default function MeuFigurino() {
  const router = useRouter();
  const { pessoa, sair } = useSessao();
  const id = pessoa?.id ?? '';
  const figurino = useFigurinoDaPessoa(id);
  const saldo = useSaldo(id);
  const parcelas = useParcelas(id);
  const rateio = useRateio();
  const consultas = [figurino, saldo, parcelas, rateio];

  let conteudo: React.ReactNode;
  if (consultas.some((c) => c.isError)) {
    conteudo = (
      <View accessibilityRole="alert" style={styles.bloco}>
        <Text style={texto.corpo}>Não foi possível carregar o seu figurino.</Text>
        <Botao
          titulo="Tentar de novo"
          variante="link"
          onPress={() => consultas.forEach((c) => c.isError && void c.refetch())}
        />
      </View>
    );
  } else if (consultas.some((c) => c.isPending)) {
    conteudo = <ActivityIndicator accessibilityLabel="Carregando o seu figurino" color={cores.primaria} />;
  } else if (!figurino.data?.tipo && !saldo.data) {
    conteudo = <Text style={texto.corpo}>Você ainda não tem figurino. Fale com a Diretoria.</Text>;
  } else {
    conteudo = (
      <Resumo
        tipo={figurino.data?.tipo?.nome ?? null}
        saldo={saldo.data ?? null}
        parcelas={parcelas.data ?? []}
        fechado={Boolean(rateio.data?.fechadoEm)}
      />
    );
  }

  return (
    <Tela>
      <Text accessibilityRole="header" style={texto.titulo}>
        Meu figurino
      </Text>
      <Text style={texto.corpo}>Olá, {pessoa?.nome}.</Text>
      {conteudo}
      <Botao titulo="Meu histórico" variante="link" onPress={() => router.push('/historico')} />
      <Botao titulo="Sair" variante="link" onPress={sair} />
    </Tela>
  );
}

function Resumo({
  tipo,
  saldo,
  parcelas,
  fechado,
}: {
  tipo: string | null;
  saldo: Saldo | null;
  parcelas: Parcela[];
  fechado: boolean;
}) {
  const debito = saldo?.debitoCentavos ?? 0;
  return (
    <>
      <View style={styles.cartao}>
        <Text style={texto.pequeno}>Figurino</Text>
        <Text style={styles.tipo}>{tipo ?? 'Sem figurino'}</Text>
        <Text style={styles.valorFigurino}>{formatarReais(debito)}</Text>
        {fechado ? null : (
          <>
            <Text style={styles.marca}>VALOR PROVISÓRIO</Text>
            <Text style={texto.pequeno}>
              O rateio ainda está aberto: o valor pode mudar até o fechamento, quando fica definitivo.
            </Text>
          </>
        )}
      </View>

      {saldo ? (
        <View style={styles.bloco}>
          {saldo.isento ? <Text style={styles.marca}>ISENTO</Text> : null}
          {debito > 0 ? (
            <ProgressoPagamento cobertoCentavos={saldo.creditosCentavos} totalCentavos={debito} />
          ) : null}
          <LinhaValor rotulo="Já pago" valor={saldo.pagoCentavos} />
          {saldo.abatimentosCentavos > 0 ? (
            <LinhaValor rotulo="Rifas, ajuda braçal e isenções" valor={saldo.abatimentosCentavos} />
          ) : null}
          <LinhaValor rotulo="Falta pagar" valor={saldo.restanteCentavos} destaque />
          {saldo.creditoAFavorCentavos > 0 ? (
            <LinhaValor rotulo="Crédito a favor" valor={saldo.creditoAFavorCentavos} />
          ) : null}
        </View>
      ) : null}

      <Text accessibilityRole="header" style={styles.secao}>
        Próximas parcelas
      </Text>
      <ProximasParcelas parcelas={parcelas} saldo={saldo} fechado={fechado} />
    </>
  );
}

function ProximasParcelas({ parcelas, saldo, fechado }: { parcelas: Parcela[]; saldo: Saldo | null; fechado: boolean }) {
  const pagoCentavos = saldo?.pagoCentavos ?? 0;
  const abatimentosCentavos = saldo?.abatimentosCentavos ?? 0;
  const situacao = useMemo(
    () => distribuirNasParcelas({ parcelas, pagoCentavos, abatimentosCentavos, hoje: hojeIso() }),
    [parcelas, pagoCentavos, abatimentosCentavos],
  );

  if (parcelas.length === 0) {
    return (
      <Text style={texto.pequeno}>
        {fechado
          ? 'Ainda não parcelado. A Diretoria define as parcelas.'
          : 'As parcelas são definidas depois do fechamento do rateio.'}
      </Text>
    );
  }
  const emAberto = situacao.filter((p) => p.status !== 'paga').slice(0, PROXIMAS);
  if (emAberto.length === 0) {
    return <Text style={texto.corpo}>Figurino quitado. Nenhuma parcela em aberto.</Text>;
  }
  return (
    <View accessibilityLabel="Próximas parcelas">
      {emAberto.map((p) => (
        <View key={p.id} style={styles.parcela}>
          <ItemParcela parcela={p} />
        </View>
      ))}
    </View>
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
  cartao: { gap: espaco.xs, padding: espaco.lg, backgroundColor: cores.superficie },
  tipo: { fontSize: 18, fontWeight: '600', color: cores.texto },
  valorFigurino: { fontSize: 28, fontWeight: '700', color: cores.texto },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
  bloco: { gap: espaco.sm },
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  parcela: { borderBottomWidth: 1, borderBottomColor: cores.superficie, paddingVertical: espaco.sm },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  rotulo: { flex: 1 },
  destaque: { fontSize: 16, fontWeight: '700', color: cores.texto },
});
