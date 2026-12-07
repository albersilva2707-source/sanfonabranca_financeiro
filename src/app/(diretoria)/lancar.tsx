// Lançar (só gestor): pagamento, ajuda braçal, isenção ou venda de rifa de uma pessoa, pelas
// RPCs lancar_pagamento, lancar_ajuda_bracal, lancar_isencao e lancar_venda_rifa. Vindo do detalhe do brincante,
// a pessoa já vem escolhida; do painel, busca pelo nome.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { EditorDivisao } from '@/components/EditorDivisao';
import { GrupoRadio, type OpcaoRadio } from '@/components/GrupoRadio';
import { Tela } from '@/components/Tela';
import { alvoToque, cores, espaco, texto } from '@/components/tema';
import { useLancarAjudaBracal, useLancarIsencao, useLancarPagamento, useSaldo } from '@/data/lancamentos';
import { type FigurinoDaPessoa, useFigurinoDaPessoa } from '@/data/parcelas';
import { usePessoas } from '@/data/pessoas';
import { type RifaResumo, useLancarVendaRifa, useRifas } from '@/data/rifas';
import {
  type CamposIsencao,
  type DadosAjudaBracal,
  type DadosIsencao,
  type DadosPagamento,
  esquemaAjudaBracal,
  esquemaIsencao,
  esquemaPagamento,
  type ModoIsencao,
  textoPreviaPercentual,
} from '@/lib/lancamento';
import { formatarReais } from '@/lib/money';
import {
  type CamposVenda,
  type DadosVenda,
  type DestinoVenda,
  esquemaVenda,
  textoTotalVenda,
  totalDaVenda,
} from '@/lib/rifa';

export default function Lancar() {
  const { pessoa } = useLocalSearchParams<{ pessoa?: string }>();
  const [pessoaId, setPessoaId] = useState<string | null>(pessoa ?? null);
  return (
    <Tela comCabecalho>
      <Text accessibilityRole="header" style={styles.secao}>
        Lançar
      </Text>
      {pessoaId ? (
        <NovoLancamento pessoaId={pessoaId} trocar={pessoa ? undefined : () => setPessoaId(null)} />
      ) : (
        <EscolherPessoa onEscolher={setPessoaId} />
      )}
    </Tela>
  );
}

function EscolherPessoa({ onEscolher }: { onEscolher: (id: string) => void }) {
  const [busca, setBusca] = useState('');
  const consulta = usePessoas(busca);
  const pessoas = consulta.data?.pages.flat() ?? [];
  return (
    <View style={styles.form}>
      <CampoTexto
        rotulo="Buscar pessoa pelo nome"
        value={busca}
        onChangeText={setBusca}
        placeholder="Ex.: Maria"
        autoCorrect={false}
      />
      {consulta.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando pessoas" color={cores.primaria} />
      ) : consulta.isError ? (
        <MensagemErro texto="Não foi possível carregar as pessoas." />
      ) : pessoas.length === 0 ? (
        <Text style={texto.pequeno}>Ninguém com esse nome.</Text>
      ) : (
        pessoas.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => onEscolher(p.id)}
            style={({ pressed }) => [styles.pessoa, pressed && styles.pressionado]}
          >
            <Text style={texto.corpo}>{p.ativo ? p.nome : `${p.nome} (inativo)`}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

type TipoNovo = 'pagamento' | 'ajuda' | 'isencao' | 'rifa';

const TIPOS: readonly OpcaoRadio<TipoNovo>[] = [
  { valor: 'pagamento', titulo: 'Pagamento' },
  { valor: 'ajuda', titulo: 'Ajuda braçal' },
  { valor: 'isencao', titulo: 'Isenção' },
  { valor: 'rifa', titulo: 'Rifa' },
];

function NovoLancamento({ pessoaId, trocar }: { pessoaId: string; trocar?: () => void }) {
  const router = useRouter();
  const pessoa = useFigurinoDaPessoa(pessoaId);
  const saldo = useSaldo(pessoaId);
  const [tipo, setTipo] = useState<TipoNovo>('pagamento');
  const feito = () => router.back();
  return (
    <View style={styles.form}>
      <View style={styles.pessoaEscolhida}>
        <Text style={styles.nome}>{pessoa.data?.nome ?? '…'}</Text>
        {saldo.data ? (
          <Text style={texto.pequeno}>Falta pagar: {formatarReais(saldo.data.restanteCentavos)}</Text>
        ) : null}
        {trocar ? <Botao titulo="Trocar pessoa" variante="link" onPress={trocar} /> : null}
      </View>
      <GrupoRadio rotulo="Tipo de lançamento" opcoes={TIPOS} valor={tipo} onChange={setTipo} />
      {tipo === 'pagamento' ? (
        <FormPagamento pessoaId={pessoaId} feito={feito} />
      ) : tipo === 'ajuda' ? (
        <FormAjudaBracal pessoaId={pessoaId} feito={feito} />
      ) : tipo === 'isencao' ? (
        <FormIsencao pessoaId={pessoaId} pessoa={pessoa.data} feito={feito} />
      ) : (
        <FormRifa vendedorId={pessoaId} vendedorNome={pessoa.data?.nome ?? ''} feito={feito} />
      )}
    </View>
  );
}

function FormPagamento({ pessoaId, feito }: { pessoaId: string; feito: () => void }) {
  const lancar = useLancarPagamento();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ valor: string }, unknown, DadosPagamento>({
    resolver: zodResolver(esquemaPagamento),
    defaultValues: { valor: '' },
  });

  async function enviar({ valorCentavos }: DadosPagamento) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync({ pessoaId, valorCentavos });
      feito();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar o pagamento. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="valor"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor do pagamento"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valor?.message}
            placeholder="Ex.: 80,00"
            keyboardType="decimal-pad"
          />
        )}
      />
      <Text style={texto.pequeno}>
        O pagamento abate as parcelas da mais antiga para a mais nova. Lançou errado? Estorne no detalhe do brincante.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar pagamento" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

function FormAjudaBracal({ pessoaId, feito }: { pessoaId: string; feito: () => void }) {
  const lancar = useLancarAjudaBracal();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ descricao: string; valor: string }, unknown, DadosAjudaBracal>({
    resolver: zodResolver(esquemaAjudaBracal),
    defaultValues: { descricao: '', valor: '' },
  });

  async function enviar(dados: DadosAjudaBracal) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync({ pessoaId, ...dados });
      feito();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar a ajuda braçal. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="descricao"
        render={({ field }) => (
          <CampoTexto
            rotulo="Descrição do trabalho"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.descricao?.message}
            placeholder="Ex.: Costura das saias"
            maxLength={200}
          />
        )}
      />
      <Controller
        control={control}
        name="valor"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor da ajuda braçal"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valor?.message}
            placeholder="Ex.: 30,00"
            keyboardType="decimal-pad"
          />
        )}
      />
      <Text style={texto.pequeno}>A ajuda braçal abate as parcelas da última para a primeira.</Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar ajuda braçal" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

const MODOS: readonly OpcaoRadio<ModoIsencao>[] = [
  { valor: 'total', titulo: 'Total', descricao: 'Zera o que falta pagar.' },
  { valor: 'valor', titulo: 'Em reais' },
  { valor: 'percentual', titulo: 'Em percentual', descricao: 'Sobre o valor do figurino.' },
];

function FormIsencao({
  pessoaId,
  pessoa,
  feito,
}: {
  pessoaId: string;
  pessoa: FigurinoDaPessoa | undefined;
  feito: () => void;
}) {
  const lancar = useLancarIsencao();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CamposIsencao, unknown, DadosIsencao>({
    resolver: zodResolver(esquemaIsencao),
    defaultValues: { modo: undefined, valor: '', percentual: '', motivo: '' },
  });
  const modo = useWatch({ control, name: 'modo' });
  const percentual = useWatch({ control, name: 'percentual' });
  // % só depois do fechamento: é sobre o valor congelado do figurino (o banco confere de novo)
  const figurino = pessoa?.valorFigurinoCentavos ?? null;
  const modos = figurino === null ? MODOS.filter((m) => m.valor !== 'percentual') : MODOS;
  const previa = figurino !== null && modo === 'percentual' ? textoPreviaPercentual(figurino, percentual) : null;

  async function enviar(dados: DadosIsencao) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync({ pessoaId, ...dados });
      feito();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar a isenção. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="modo"
        render={({ field }) => (
          <GrupoRadio
            rotulo="Tipo de isenção"
            opcoes={modos}
            valor={field.value as ModoIsencao | undefined}
            onChange={field.onChange}
            erro={errors.modo?.message}
          />
        )}
      />
      {figurino === null ? <Text style={texto.pequeno}>Isenção em % só depois do fechamento do rateio.</Text> : null}
      {modo === 'valor' ? (
        <Controller
          control={control}
          name="valor"
          render={({ field }) => (
            <CampoTexto
              rotulo="Valor da isenção"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              erro={errors.valor?.message}
              placeholder="Ex.: 20,00"
              keyboardType="decimal-pad"
            />
          )}
        />
      ) : null}
      {modo === 'percentual' ? (
        <Controller
          control={control}
          name="percentual"
          render={({ field }) => (
            <CampoTexto
              rotulo="Percentual do figurino"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              erro={errors.percentual?.message}
              placeholder="Ex.: 50 ou 33,33"
              keyboardType="decimal-pad"
            />
          )}
        />
      ) : null}
      {previa ? <Text style={texto.corpo}>{previa}</Text> : null}
      <Controller
        control={control}
        name="motivo"
        render={({ field }) => (
          <CampoTexto
            rotulo="Motivo da isenção"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.motivo?.message}
            placeholder="Ex.: Família da diretoria"
            maxLength={200}
          />
        )}
      />
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar isenção" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

// Não existe opção "grupo": o crédito é sempre de pessoas (critério 4).
const DESTINOS: readonly OpcaoRadio<DestinoVenda>[] = [
  { valor: 'vendedor', titulo: 'Para quem vendeu', descricao: 'Todo o crédito fica com o vendedor.' },
  { valor: 'dividir', titulo: 'Dividir entre pessoas', descricao: 'A soma tem que dar o valor da venda.' },
];

function FormRifa({
  vendedorId,
  vendedorNome,
  feito,
}: {
  vendedorId: string;
  vendedorNome: string;
  feito: () => void;
}) {
  const rifas = useRifas();
  if (rifas.isPending) return <ActivityIndicator accessibilityLabel="Carregando rifas" color={cores.primaria} />;
  if (rifas.isError) return <MensagemErro texto="Não foi possível carregar as rifas." />;
  if (rifas.data.length === 0) {
    return <Text style={texto.corpo}>Nenhuma rifa cadastrada. Cadastre a rifa na tela Rifas.</Text>;
  }
  return <FormVenda lista={rifas.data} vendedorId={vendedorId} vendedorNome={vendedorNome} feito={feito} />;
}

function FormVenda({
  lista,
  vendedorId,
  vendedorNome,
  feito,
}: {
  lista: RifaResumo[];
  vendedorId: string;
  vendedorNome: string;
  feito: () => void;
}) {
  const lancar = useLancarVendaRifa();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<CamposVenda, unknown, DadosVenda>({
    resolver: zodResolver(esquemaVenda(lista)),
    defaultValues: { rifaId: undefined, quantidade: '', destino: 'vendedor', partes: [] },
  });
  const rifaId = useWatch({ control, name: 'rifaId' });
  const quantidade = useWatch({ control, name: 'quantidade' });
  const destino = useWatch({ control, name: 'destino' });
  const rifa = lista.find((r) => r.id === rifaId);
  const total = rifa ? totalDaVenda(quantidade, rifa.valorBilheteCentavos) : null;
  const textoTotal = rifa ? textoTotalVenda(quantidade, rifa.valorBilheteCentavos) : null;

  async function enviar(dados: DadosVenda) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync({ vendedorId, ...dados });
      feito();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar a venda. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="rifaId"
        render={({ field }) => (
          <GrupoRadio
            rotulo="Rifa"
            opcoes={lista.map((r) => ({
              valor: r.id,
              titulo: r.nome,
              descricao: `${formatarReais(r.valorBilheteCentavos)} o bilhete`,
            }))}
            valor={field.value}
            onChange={field.onChange}
            erro={errors.rifaId?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="quantidade"
        render={({ field }) => (
          <CampoTexto
            rotulo="Quantidade de bilhetes"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.quantidade?.message}
            placeholder="Ex.: 5"
            keyboardType="number-pad"
          />
        )}
      />
      {textoTotal ? <Text style={texto.corpo}>{textoTotal}</Text> : null}
      <Controller
        control={control}
        name="destino"
        render={({ field }) => (
          <GrupoRadio
            rotulo="Quem recebe o crédito"
            opcoes={DESTINOS}
            valor={field.value as DestinoVenda | undefined}
            onChange={(valor) => {
              field.onChange(valor);
              // a divisão começa com quem vendeu
              if (valor === 'dividir' && getValues('partes').length === 0) {
                setValue('partes', [{ pessoaId: vendedorId, nome: vendedorNome, valor: '' }]);
              }
            }}
            erro={errors.destino?.message}
          />
        )}
      />
      {destino === 'dividir' ? (
        <Controller
          control={control}
          name="partes"
          render={({ field }) => (
            <EditorDivisao
              totalCentavos={total}
              partes={field.value}
              onChange={field.onChange}
              erro={errors.partes?.message}
            />
          )}
        />
      ) : null}
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar venda" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </View>
  );
}

const styles = StyleSheet.create({
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  form: { gap: espaco.md },
  pessoa: { minHeight: alvoToque, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: cores.superficie },
  pressionado: { backgroundColor: cores.superficie },
  pessoaEscolhida: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  nome: { fontSize: 18, fontWeight: '600', color: cores.texto },
});
