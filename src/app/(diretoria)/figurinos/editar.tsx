// Criar (sem id) ou editar (com ?id=) um tipo de figurino. Só gestor chega aqui;
// a RLS barra os outros de qualquer forma.
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Text } from 'react-native';

import { AvisoRateioFechado } from '@/components/AvisoRateioFechado';
import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { cores, texto } from '@/components/tema';
import { useSalvarTipo, useTipo, type Tipo } from '@/data/tipos';
import { esquemaTipo, valorParaCampo, type DadosTipo } from '@/lib/tipo';

export default function EditarTipo() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const consulta = useTipo(id);

  if (id === undefined) return <FormularioTipo />;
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
        <MensagemErro texto="Não foi possível carregar este tipo." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </Tela>
    );
  }
  return <FormularioTipo tipo={consulta.data} />;
}

function FormularioTipo({ tipo }: { tipo?: Tipo }) {
  const router = useRouter();
  const salvar = useSalvarTipo();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(esquemaTipo),
    defaultValues: { nome: tipo?.nome ?? '', valorFixado: valorParaCampo(tipo?.valorFixadoCentavos ?? null) },
  });

  async function enviar(dados: DadosTipo) {
    setErroServidor(null);
    try {
      await salvar.mutateAsync(tipo ? { id: tipo.id, ...dados } : dados);
      router.back();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível salvar o tipo. Tente de novo.');
    }
  }

  return (
    <Tela comCabecalho>
      <Stack.Screen options={{ title: tipo ? 'Editar tipo' : 'Novo tipo' }} />
      <AvisoRateioFechado texto="Os débitos já estão congelados: o valor fixado não muda mais. O nome ainda pode ser trocado." />
      <Controller
        control={control}
        name="nome"
        render={({ field }) => (
          <CampoTexto
            rotulo="Nome"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.nome?.message}
            placeholder="Ex.: Dama"
            autoCapitalize="words"
          />
        )}
      />
      <Controller
        control={control}
        name="valorFixado"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor fixado (opcional)"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valorFixado?.message}
            placeholder="Ex.: 200,00"
            keyboardType="decimal-pad"
          />
        )}
      />
      <Text style={texto.pequeno}>
        Deixe em branco para cobrar o valor calculado pelo rateio. Se preencher, este valor substitui o calculado e o
        app mostra a diferença.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Salvar" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </Tela>
  );
}
