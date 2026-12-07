// Detalhe do brincante: figurino, saldo (view saldo_brincante), parcelas com o status
// de cada uma (src/domain/parcelas.ts) e lançamentos. Gestor parcela (depois do
// fechamento), muda vencimentos, lança e estorna; Diretoria (consulta) só vê.
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { ItemLancamento } from '@/components/ItemLancamento';
import { ItemParcela } from '@/components/ItemParcela';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useEstornarLancamento, useLancamentos, useSaldo, type LancamentoDetalhe } from '@/data/lancamentos';
import {
  useAlterarVencimento,
  useFigurinoDaPessoa,
  useGerarParcelas,
  useParcelas,
  type FigurinoDaPessoa,
} from '@/data/parcelas';
import { useSalvarPessoa } from '@/data/pessoas';
import { useRateio } from '@/data/rateio';
import { distribuirNasParcelas } from '@/domain/parcelas';
import type { Parcela, ParcelaSituacao, Saldo } from '@/domain/tipos';
import { esquemaEstorno, formatarData, type DadosEstorno } from '@/lib/gasto';
import { descreverLancamento } from '@/lib/lancamento';
import { formatarReais } from '@/lib/money';
import {
  esquemaParcelamento,
  esquemaVencimento,
  hojeIso,
  textoPrevia,
  type CamposParcelamento,
  type DadosParcelamento,
} from '@/lib/parcela';

export default function DetalheBrincante() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { pessoa: usuario } = useSessao();
  const gestor = usuario?.papel === 'gestor';
  const pessoa = useFigurinoDaPessoa(id);
  const parcelas = useParcelas(id);
  const rateio = useRateio();
  const saldo = useSaldo(id);
  const lancamentos = useLancamentos(id);

  if (pessoa.isError || parcelas.isError || saldo.isError || lancamentos.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar o brincante." />
      </Tela>
    );
  }
  if (!pessoa.data || !parcelas.data || saldo.isPending || !lancamentos.data) {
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
      {saldo.data ? <ResumoSaldo saldo={saldo.data} provisorio={!fechado} /> : null}
      {gestor ? (
        <Botao titulo="Novo lançamento" onPress={() => router.push({ pathname: '/lancar', params: { pessoa: id } })} />
      ) : null}

      <Text accessibilityRole="header" style={styles.secao}>
        Parcelas
      </Text>
      {parcelas.data.length > 0 ? (
        <ListaParcelas pessoaId={id} parcelas={parcelas.data} saldo={saldo.data} gestor={gestor} />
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

      <Text accessibilityRole="header" style={styles.secao}>
        Lançamentos
      </Text>
      <Lancamentos pessoaId={id} lancamentos={lancamentos.data} gestor={gestor} />
      <Botao
        titulo="Ver no histórico"
        variante="link"
        onPress={() => router.push({ pathname: '/historico', params: { pessoa: id, nome: dados.nome } })}
      />
      {gestor ? <AtivoOuInativo pessoa={dados} /> : null}
    </Tela>
  );
}

function textoFigurino(p: FigurinoDaPessoa): string {
  if (!p.tipo) return 'Sem figurino no rateio.';
  if (p.valorFigurinoCentavos === null) return `Figurino: ${p.tipo.nome} · valor definido no fechamento do rateio`;
  return `Figurino: ${p.tipo.nome} · ${formatarReais(p.valorFigurinoCentavos)} (congelado no fechamento)`;
}

/** Só gestor. Inativar pede confirmação; a dívida continua (SPEC: "Brincante que sai do grupo"). */
function AtivoOuInativo({ pessoa }: { pessoa: FigurinoDaPessoa }) {
  const salvar = useSalvarPessoa();
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function mudar(ativo: boolean) {
    setErro(null);
    setSalvando(true);
    try {
      await salvar.mutateAsync({ id: pessoa.id, ativo });
      setConfirmando(false);
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar. Tente de novo.');
    } finally {
      setSalvando(false);
    }
  }

  return (
    <View style={styles.form}>
      <Text accessibilityRole="header" style={styles.secao}>
        Situação
      </Text>
      {!pessoa.ativo ? (
        <>
          <Text style={texto.pequeno}>Inativo: continua devendo e pode pagar, mas não entra em novas vendas de rifa.</Text>
          <Botao titulo="Reativar" variante="link" onPress={() => void mudar(true)} carregando={salvando} />
        </>
      ) : confirmando ? (
        <>
          <Text style={texto.corpo}>
            A dívida, as parcelas e o histórico continuam. {pessoa.nome} segue entrando no app para ver o saldo e pode
            continuar pagando.
          </Text>
          <Botao titulo="Confirmar inativação" onPress={() => void mudar(false)} carregando={salvando} />
          <Botao titulo="Cancelar" variante="link" onPress={() => setConfirmando(false)} />
        </>
      ) : (
        <Botao titulo="Marcar como inativo" variante="link" onPress={() => setConfirmando(true)} />
      )}
      <MensagemErro texto={erro} />
    </View>
  );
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

function ListaParcelas({
  pessoaId,
  parcelas,
  saldo,
  gestor,
}: {
  pessoaId: string;
  parcelas: Parcela[];
  saldo: Saldo | null;
  gestor: boolean;
}) {
  const pagoCentavos = saldo?.pagoCentavos ?? 0;
  const abatimentosCentavos = saldo?.abatimentosCentavos ?? 0;
  const situacao = useMemo(
    () => distribuirNasParcelas({ parcelas, pagoCentavos, abatimentosCentavos, hoje: hojeIso() }),
    [parcelas, pagoCentavos, abatimentosCentavos],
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

function ResumoSaldo({ saldo, provisorio }: { saldo: Saldo; provisorio: boolean }) {
  return (
    <View style={styles.saldo}>
      {saldo.isento ? <Text style={styles.marca}>ISENTO</Text> : null}
      <LinhaValor rotulo="Pago" valor={saldo.pagoCentavos} />
      {saldo.abatimentosCentavos > 0 ? (
        <LinhaValor rotulo="Rifas, ajuda braçal e isenções" valor={saldo.abatimentosCentavos} />
      ) : null}
      <LinhaValor rotulo="Falta pagar" valor={saldo.restanteCentavos} destaque />
      {saldo.creditoAFavorCentavos > 0 ? (
        <LinhaValor rotulo="Crédito a favor" valor={saldo.creditoAFavorCentavos} />
      ) : null}
      {provisorio ? (
        <Text style={texto.pequeno}>Valor provisório: o débito só fica definido no fechamento do rateio.</Text>
      ) : null}
    </View>
  );
}

function LinhaValor({ rotulo, valor, destaque = false }: { rotulo: string; valor: number; destaque?: boolean }) {
  const reais = formatarReais(valor);
  return (
    <View accessible accessibilityLabel={`${rotulo}: ${reais}`} style={styles.linha}>
      <Text style={[styles.textos, destaque ? styles.destaque : texto.corpo]}>{rotulo}</Text>
      <Text style={destaque ? styles.destaque : texto.corpo}>{reais}</Text>
    </View>
  );
}

function Lancamentos({
  pessoaId,
  lancamentos,
  gestor,
}: {
  pessoaId: string;
  lancamentos: LancamentoDetalhe[];
  gestor: boolean;
}) {
  const [estornando, setEstornando] = useState<string | null>(null);
  if (lancamentos.length === 0) return <Text style={texto.pequeno}>Nenhum lançamento ainda.</Text>;
  const estornados = new Set(lancamentos.map((l) => l.estornoDe).filter(Boolean));
  return (
    <View>
      {lancamentos.map((l) => {
        const estornado = estornados.has(l.id);
        const podeEstornar = gestor && !estornado && l.tipo !== 'estorno';
        return (
          <ItemLancamento
            key={l.id}
            lancamento={l}
            estornado={estornado}
            acao={
              !podeEstornar ? null : estornando === l.id ? (
                <EstornarLancamento pessoaId={pessoaId} lancamentoId={l.id} fechar={() => setEstornando(null)} />
              ) : (
                <Botao
                  titulo={`Estornar ${descreverLancamento(l).toLowerCase()} de ${formatarReais(l.valorCentavos)}`}
                  variante="link"
                  onPress={() => setEstornando(l.id)}
                />
              )
            }
          />
        );
      })}
    </View>
  );
}

function EstornarLancamento({
  pessoaId,
  lancamentoId,
  fechar,
}: {
  pessoaId: string;
  lancamentoId: string;
  fechar: () => void;
}) {
  const estornar = useEstornarLancamento(pessoaId);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ motivo: string }, unknown, DadosEstorno>({
    resolver: zodResolver(esquemaEstorno),
    defaultValues: { motivo: '' },
  });

  async function enviar({ motivo }: DadosEstorno) {
    setErroServidor(null);
    try {
      await estornar.mutateAsync({ id: lancamentoId, motivo });
      fechar();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível estornar. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="motivo"
        render={({ field }) => (
          <CampoTexto
            rotulo="Motivo do estorno"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.motivo?.message}
            placeholder="Ex.: valor digitado errado"
          />
        )}
      />
      <Text style={texto.pequeno}>O lançamento não é apagado: o estorno fica no histórico com o motivo.</Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Confirmar estorno" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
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
  saldo: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  destaque: { fontSize: 16, fontWeight: '700', color: cores.texto },
});
