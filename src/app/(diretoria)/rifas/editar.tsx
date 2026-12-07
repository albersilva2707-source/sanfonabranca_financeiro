// Criar (sem id) ou editar (com ?id=) uma rifa. Só gestor chega aqui; a RLS barra os
// outros de qualquer forma. Com venda, o valor do bilhete trava (o banco recusa: QFE13).
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, Text } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { cores, texto } from '@/components/tema';
import { type RifaResumo, useRifa, useSalvarRifa } from '@/data/rifas';
import { type CamposRifa, type DadosRifa, esquemaRifa } from '@/lib/rifa';
import { valorParaCampo } from '@/lib/tipo';

export default function EditarRifa() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return id === undefined ? <FormularioRifa /> : <CarregarRifa id={id} />;
}

function CarregarRifa({ id }: { id: string }) {
  const consulta = useRifa(id);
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
        <MensagemErro texto="Não foi possível carregar esta rifa." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void consulta.refetch()} />
      </Tela>
    );
  }
  return <FormularioRifa rifa={consulta.data} />;
}

function FormularioRifa({ rifa }: { rifa?: RifaResumo }) {
  const router = useRouter();
  const salvar = useSalvarRifa();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const valorTravado = (rifa?.vendas ?? 0) > 0;
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CamposRifa, unknown, DadosRifa>({
    resolver: zodResolver(esquemaRifa),
    defaultValues: { nome: rifa?.nome ?? '', valor: valorParaCampo(rifa?.valorBilheteCentavos ?? null) },
  });

  async function enviar(dados: DadosRifa) {
    setErroServidor(null);
    try {
      await salvar.mutateAsync(rifa ? { id: rifa.id, ...dados } : dados);
      router.back();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível salvar a rifa. Tente de novo.');
    }
  }

  return (
    <Tela comCabecalho>
      <Stack.Screen options={{ title: rifa ? 'Editar rifa' : 'Nova rifa' }} />
      <Controller
        control={control}
        name="nome"
        render={({ field }) => (
          <CampoTexto
            rotulo="Nome da rifa"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.nome?.message}
            placeholder="Ex.: Rifa do São João"
            maxLength={60}
          />
        )}
      />
      <Controller
        control={control}
        name="valor"
        render={({ field }) => (
          <CampoTexto
            rotulo="Valor do bilhete"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            erro={errors.valor?.message}
            placeholder="Ex.: 10,00"
            keyboardType="decimal-pad"
            editable={!valorTravado}
          />
        )}
      />
      {valorTravado ? <Text style={texto.pequeno}>Esta rifa já tem venda: o valor do bilhete não muda.</Text> : null}
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Salvar" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
    </Tela>
  );
}
