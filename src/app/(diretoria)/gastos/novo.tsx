// Lançar um gasto (só gestor; a RLS barra os outros). Validação local com Zod.
import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AvisoRateioFechado } from '@/components/AvisoRateioFechado';
import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { GrupoRadio } from '@/components/GrupoRadio';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useLancarGasto } from '@/data/gastos';
import { useTipos } from '@/data/tipos';
import {
  CATEGORIAS,
  esquemaGasto,
  hojeNoCampo,
  lerQuantidade,
  ROTULO_CATEGORIA,
  totalPorQuantidade,
  type NovoGasto as Dados,
} from '@/lib/gasto';
import { formatarReais, lerReais } from '@/lib/money';

const OPCOES_CATEGORIA = CATEGORIAS.map((c) => ({ valor: c, titulo: ROTULO_CATEGORIA[c] }));
const SEM_TIPO = '';

export default function NovoGasto() {
  const router = useRouter();
  const lancar = useLancarGasto();
  const tipos = useTipos();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(esquemaGasto),
    defaultValues: {
      descricao: '',
      categoria: undefined,
      valor: '',
      data: hojeNoCampo(),
      tipoId: SEM_TIPO,
      quantidade: '',
      valorUnitario: '',
    },
  });
  const [quantidade, valorUnitario] = useWatch({ control, name: ['quantidade', 'valorUnitario'] });
  const milesimos = lerQuantidade(quantidade);
  const unitario = lerReais(valorUnitario);
  const previa = milesimos !== null && unitario !== null ? totalPorQuantidade(milesimos, unitario) : null;

  async function enviar(dados: Dados) {
    setErroServidor(null);
    try {
      await lancar.mutateAsync(dados);
      router.back();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível lançar o gasto. Tente de novo.');
    }
  }

  return (
    <Tela comCabecalho>
      <AvisoRateioFechado texto="Este gasto vai entrar como GASTO EXTRA: aparece no relatório, mas não muda o débito de ninguém." />
      <Controller
        control={control}
        name="descricao"
        render={({ field }) => (
          <CampoTexto
            rotulo="Descrição"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.descricao?.message}
            placeholder="Ex.: Cetim vermelho"
          />
        )}
      />
      <Controller
        control={control}
        name="categoria"
        render={({ field }) => (
          <GrupoRadio
            rotulo="Categoria"
            opcoes={OPCOES_CATEGORIA}
            valor={field.value}
            onChange={field.onChange}
            erro={errors.categoria?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="valor"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor total"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valor?.message}
            placeholder="Ex.: 150,00"
            keyboardType="decimal-pad"
          />
        )}
      />
      <View style={styles.linha}>
        <View style={styles.coluna}>
          <Controller
            control={control}
            name="quantidade"
            render={({ field }) => (
              <CampoTexto
                rotulo="Quantidade (opcional)"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                erro={errors.quantidade?.message}
                placeholder="Ex.: 2,5"
                keyboardType="decimal-pad"
              />
            )}
          />
        </View>
        <View style={styles.coluna}>
          <Controller
            control={control}
            name="valorUnitario"
            render={({ field }) => (
              <CampoTexto
                rotulo="Valor unitário (opcional)"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                erro={errors.valorUnitario?.message}
                placeholder="Ex.: 15,00"
                keyboardType="decimal-pad"
              />
            )}
          />
        </View>
      </View>
      {previa !== null ? (
        <Text accessibilityLiveRegion="polite" style={texto.pequeno}>
          Quantidade × valor unitário = {formatarReais(previa)}
        </Text>
      ) : null}
      <Controller
        control={control}
        name="data"
        render={({ field }) => (
          <CampoTexto
            rotulo="Data"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.data?.message}
            placeholder="dd/mm/aaaa"
            keyboardType="numbers-and-punctuation"
          />
        )}
      />
      {tipos.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando figurinos" color={cores.primaria} />
      ) : tipos.isError ? (
        <View>
          <MensagemErro texto="Não foi possível carregar os figurinos." />
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void tipos.refetch()} />
        </View>
      ) : (
        <Controller
          control={control}
          name="tipoId"
          render={({ field }) => (
            <GrupoRadio
              rotulo="Figurino"
              valor={field.value}
              onChange={field.onChange}
              opcoes={[
                { valor: SEM_TIPO, titulo: 'Nenhum', descricao: 'Despesa geral, rateada entre todos.' },
                ...tipos.data.map((t) => ({ valor: t.id, titulo: t.nome })),
              ]}
            />
          )}
        />
      )}
      <Text style={texto.pequeno}>
        Só material ligado a um figurino entra no custo daquele tipo. Os outros gastos são despesas gerais.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Lançar gasto" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </Tela>
  );
}

const styles = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco.md },
  coluna: { flexGrow: 1, flexBasis: 140 },
});
