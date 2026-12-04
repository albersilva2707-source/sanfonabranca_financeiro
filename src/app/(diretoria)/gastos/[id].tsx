// Detalhe de um gasto. O gestor pode estorná-lo com motivo: o gasto sai do custo
// dos figurinos e continua aqui, marcado como estornado. Nada é apagado.
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import { useEstornarGasto, useGasto, type Gasto } from '@/data/gastos';
import {
  esquemaEstorno,
  formatarData,
  formatarDataLocal,
  formatarQuantidade,
  ROTULO_CATEGORIA,
  type DadosEstorno,
} from '@/lib/gasto';
import { formatarReais } from '@/lib/money';

export default function DetalheGasto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { pessoa } = useSessao();
  const consulta = useGasto(id);

  if (consulta.isPending) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando" color={cores.primaria} />
      </Tela>
    );
  }
  if (consulta.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar este gasto." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </Tela>
    );
  }

  const gasto = consulta.data;
  return (
    <Tela comCabecalho>
      <Dados gasto={gasto} />
      {gasto.estornadoEm ? (
        <Estornado gasto={gasto} />
      ) : pessoa?.papel === 'gestor' ? (
        <Estornar id={gasto.id} />
      ) : null}
    </Tela>
  );
}

function Dados({ gasto }: { gasto: Gasto }) {
  const estornado = gasto.estornadoEm !== null;
  return (
    <View style={styles.secao}>
      <Text accessibilityRole="header" style={texto.titulo}>
        {gasto.descricao}
      </Text>
      <Text
        style={[styles.valor, estornado && styles.riscado]}
        accessibilityLabel={estornado ? `${formatarReais(gasto.valorCentavos)}, estornado` : undefined}
      >
        {formatarReais(gasto.valorCentavos)}
      </Text>
      {gasto.quantidade !== null && gasto.valorUnitarioCentavos !== null ? (
        <Text style={texto.pequeno}>
          {formatarQuantidade(gasto.quantidade)} × {formatarReais(gasto.valorUnitarioCentavos)}
        </Text>
      ) : null}
      <Text style={texto.corpo}>
        {[formatarData(gasto.data), ROTULO_CATEGORIA[gasto.categoria], gasto.tipo?.nome ?? 'Despesa geral'].join(' · ')}
      </Text>
      {gasto.extra ? <Text style={styles.marca}>GASTO EXTRA</Text> : null}
      <Text style={texto.pequeno}>Lançado por {gasto.criadoPor.nome}</Text>
    </View>
  );
}

function Estornado({ gasto }: { gasto: Gasto }) {
  return (
    <View style={[styles.secao, styles.caixa]}>
      <Text style={styles.marca}>ESTORNADO</Text>
      <Text style={texto.corpo}>Motivo: {gasto.motivoEstorno}</Text>
      <Text style={texto.pequeno}>
        Estornado por {gasto.estornadoPor?.nome} em {formatarDataLocal(new Date(gasto.estornadoEm!))}
      </Text>
      <Text style={texto.pequeno}>Não entra no custo dos figurinos.</Text>
    </View>
  );
}

function Estornar({ id }: { id: string }) {
  const estornar = useEstornarGasto();
  const [aberto, setAberto] = useState(false);
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(esquemaEstorno), defaultValues: { motivo: '' } });

  if (!aberto) {
    return <Botao titulo="Estornar gasto" variante="link" onPress={() => setAberto(true)} />;
  }

  async function confirmar({ motivo }: DadosEstorno) {
    setErroServidor(null);
    try {
      await estornar.mutateAsync({ id, motivo });
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível estornar. Tente de novo.');
    }
  }

  return (
    <View style={[styles.secao, styles.caixa]}>
      <Text style={texto.corpo}>
        O gasto sai do custo dos figurinos e fica marcado como estornado. Isso não pode ser desfeito; para corrigir
        um valor, lance o gasto de novo.
      </Text>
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
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Confirmar estorno" onPress={handleSubmit(confirmar)} carregando={isSubmitting} />
      <Botao
        titulo="Cancelar"
        variante="link"
        onPress={() => {
          reset();
          setErroServidor(null);
          setAberto(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  secao: { gap: espaco.sm },
  caixa: { padding: espaco.md, backgroundColor: cores.superficie },
  valor: { fontSize: 20, fontWeight: '700', color: cores.texto },
  riscado: { textDecorationLine: 'line-through', color: cores.textoSecundario },
  marca: { fontSize: 12, fontWeight: '700', color: cores.primaria, letterSpacing: 0.5 },
});
