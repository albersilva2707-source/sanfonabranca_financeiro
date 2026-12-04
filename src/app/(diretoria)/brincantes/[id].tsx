// Detalhe do brincante: figurino, valor congelado e parcelas com o status de cada
// uma (src/domain/parcelas.ts). Gestor parcela (depois do fechamento) e muda
// vencimentos; Diretoria (consulta) só vê.
// Pagamentos e abatimentos chegam na T12: até lá, o status vem sem créditos.
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import {
  useAlterarVencimento,
  useFigurinoDaPessoa,
  useGerarParcelas,
  useParcelas,
  type FigurinoDaPessoa,
} from '@/data/parcelas';
import { useRateio } from '@/data/rateio';
import { distribuirNasParcelas } from '@/domain/parcelas';
import type { Parcela, ParcelaSituacao } from '@/domain/tipos';
import { formatarData } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';
import {
  esquemaParcelamento,
  esquemaVencimento,
  hojeIso,
  ROTULO_STATUS,
  textoPrevia,
  type CamposParcelamento,
  type DadosParcelamento,
} from '@/lib/parcela';

export default function DetalheBrincante() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pessoa: usuario } = useSessao();
  const gestor = usuario?.papel === 'gestor';
  const pessoa = useFigurinoDaPessoa(id);
  const parcelas = useParcelas(id);
  const rateio = useRateio();

  if (pessoa.isError || parcelas.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar o brincante." />
      </Tela>
    );
  }
  if (!pessoa.data || !parcelas.data) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando brincante" color={cores.primaria} />
      </Tela>
    );
  }

  const dados = pessoa.data;
  const fechado = Boolean(rateio.data?.fechadoEm);
  return (
    <Tela comCabecalho>
      <Stack.Screen options={{ title: dados.nome }} />
      <View style={styles.cabecalho}>
        <Text accessibilityRole="header" style={texto.titulo}>
          {dados.nome}
        </Text>
        {dados.ativo ? null : <Text style={styles.marca}>INATIVO · a dívida continua</Text>}
        <Text style={texto.corpo}>{textoFigurino(dados)}</Text>
      </View>

      <Text accessibilityRole="header" style={styles.secao}>
        Parcelas
      </Text>
      {parcelas.data.length > 0 ? (
        <ListaParcelas pessoaId={id} parcelas={parcelas.data} gestor={gestor} />
      ) : dados.valorFigurinoCentavos === null ? (
        <Text style={texto.pequeno}>
          {dados.tipo && !fechado
            ? 'O parcelamento é feito depois do fechamento do rateio.'
            : 'Sem figurino no rateio fechado: não há o que parcelar.'}
        </Text>
      ) : gestor ? (
        <FormParcelamento pessoaId={id} valorCentavos={dados.valorFigurinoCentavos} />
      ) : (
        <Text style={texto.pequeno}>Ainda não parcelado.</Text>
      )}
    </Tela>
  );
}

function textoFigurino(p: FigurinoDaPessoa): string {
  if (!p.tipo) return 'Sem figurino no rateio.';
  if (p.valorFigurinoCentavos === null) return `Figurino: ${p.tipo.nome} · valor definido no fechamento do rateio`;
  return `Figurino: ${p.tipo.nome} · ${formatarReais(p.valorFigurinoCentavos)} (congelado no fechamento)`;
}

function FormParcelamento({ pessoaId, valorCentavos }: { pessoaId: string; valorCentavos: number }) {
  const gerar = useGerarParcelas(pessoaId);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CamposParcelamento, unknown, DadosParcelamento>({
    resolver: zodResolver(esquemaParcelamento),
    defaultValues: { quantidade: '', primeiroVencimento: '' },
  });
  const previa = textoPrevia(valorCentavos, useWatch({ control, name: 'quantidade' }));

  async function enviar(dados: DadosParcelamento) {
    setErroServidor(null);
    try {
      await gerar.mutateAsync(dados);
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível parcelar. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="quantidade"
        render={({ field }) => (
          <CampoTexto
            rotulo="Quantidade de parcelas"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.quantidade?.message}
            placeholder="De 1 a 12"
            keyboardType="number-pad"
          />
        )}
      />
      <Controller
        control={control}
        name="primeiroVencimento"
        render={({ field }) => (
          <CampoTexto
            rotulo="Vencimento da 1ª parcela"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.primeiroVencimento?.message}
            placeholder="dd/mm/aaaa"
            keyboardType="numbers-and-punctuation"
          />
        )}
      />
      {previa ? <Text style={texto.corpo}>{previa}</Text> : null}
      <Text style={texto.pequeno}>
        As parcelas seguintes vencem no mesmo dia dos meses seguintes. Depois de gerado, o parcelamento não muda; só os
        vencimentos podem ser editados.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Gerar parcelas" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

function ListaParcelas({ pessoaId, parcelas, gestor }: { pessoaId: string; parcelas: Parcela[]; gestor: boolean }) {
  const situacao = useMemo(
    () => distribuirNasParcelas({ parcelas, pagoCentavos: 0, abatimentosCentavos: 0, hoje: hojeIso() }),
    [parcelas],
  );
  const [editando, setEditando] = useState<string | null>(null);
  return (
    <View>
      {situacao.map((p) => (
        <View key={p.id} style={styles.parcela}>
          <ItemParcela parcela={p} />
          {gestor && editando === p.id ? (
            <EditarVencimento pessoaId={pessoaId} parcela={p} fechar={() => setEditando(null)} />
          ) : gestor ? (
            <Botao
              titulo={`Mudar vencimento da ${p.numero}ª parcela`}
              variante="link"
              onPress={() => setEditando(p.id)}
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function ItemParcela({ parcela: p }: { parcela: ParcelaSituacao }) {
  const titulo = `${p.numero}ª parcela, vence ${formatarData(p.vencimento)}`;
  const valor = formatarReais(p.valorCentavos);
  const status = ROTULO_STATUS[p.status];
  return (
    <View accessible accessibilityLabel={`${titulo}, ${valor}, ${status}`} style={styles.linha}>
      <View style={styles.textos}>
        <Text style={texto.corpo}>{titulo}</Text>
        <Text style={p.status === 'atrasada' ? styles.atrasada : texto.pequeno}>
          {p.status === 'parcial' ? `${status} · falta ${formatarReais(p.restanteCentavos)}` : status}
        </Text>
      </View>
      <Text style={styles.valor}>{valor}</Text>
    </View>
  );
}

function EditarVencimento({
  pessoaId,
  parcela,
  fechar,
}: {
  pessoaId: string;
  parcela: ParcelaSituacao;
  fechar: () => void;
}) {
  const alterar = useAlterarVencimento(pessoaId);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ vencimento: string }, unknown, { vencimento: string }>({
    resolver: zodResolver(esquemaVencimento),
    defaultValues: { vencimento: formatarData(parcela.vencimento) },
  });

  async function enviar({ vencimento }: { vencimento: string }) {
    setErroServidor(null);
    try {
      await alterar.mutateAsync({ id: parcela.id, vencimento });
      fechar();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível mudar o vencimento. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="vencimento"
        render={({ field }) => (
          <CampoTexto
            rotulo={`Novo vencimento da ${parcela.numero}ª parcela`}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.vencimento?.message}
            placeholder="dd/mm/aaaa"
            keyboardType="numbers-and-punctuation"
          />
        )}
      />
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Salvar vencimento" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
      <Botao titulo="Cancelar" variante="link" onPress={fechar} />
    </View>
  );
}

const styles = StyleSheet.create({
  cabecalho: { gap: espaco.xs },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  form: { gap: espaco.md },
  parcela: { borderBottomWidth: 1, borderBottomColor: cores.superficie, paddingVertical: espaco.sm, gap: espaco.xs },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco.md },
  textos: { flex: 1, gap: espaco.xs },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  atrasada: { fontSize: 14, fontWeight: '700', color: cores.erro },
});
