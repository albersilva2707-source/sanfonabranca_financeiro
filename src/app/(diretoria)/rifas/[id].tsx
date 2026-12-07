// Uma rifa e as suas vendas, com quem tem o crédito hoje. O gestor troca os
// beneficiários (RPC trocar_beneficiarios: estorna os créditos atuais e lança a nova
// divisão) ou estorna a venda inteira (estornar_venda_rifa). Vendas novas: tela Lançar.
import { zodResolver } from '@hookform/resolvers/zod';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { EditorDivisao } from '@/components/EditorDivisao';
import { Tela } from '@/components/Tela';
import { cores, espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';
import {
  useEstornarVendaRifa,
  useRifa,
  useTrocarBeneficiarios,
  useVendasRifa,
  type VendaRifa,
} from '@/data/rifas';
import { type DadosEstorno, esquemaEstorno, formatarDataLocal } from '@/lib/gasto';
import { formatarReais } from '@/lib/money';
import { type CamposTroca, type DadosTroca, esquemaTroca } from '@/lib/rifa';
import { valorParaCampo } from '@/lib/tipo';

export default function DetalheRifa() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { pessoa } = useSessao();
  const gestor = pessoa?.papel === 'gestor';
  const rifa = useRifa(id);
  const vendas = useVendasRifa(id);

  if (rifa.isPending) {
    return (
      <Tela comCabecalho>
        <ActivityIndicator accessibilityLabel="Carregando" color={cores.primaria} />
      </Tela>
    );
  }
  if (rifa.isError) {
    return (
      <Tela comCabecalho>
        <MensagemErro texto="Não foi possível carregar esta rifa." />
        <Botao titulo="Tentar de novo" variante="link" onPress={() => void rifa.refetch()} />
      </Tela>
    );
  }

  const r = rifa.data;
  return (
    <Tela comCabecalho>
      <Stack.Screen options={{ title: r.nome }} />
      <View style={styles.resumo}>
        <Text style={styles.destaque}>{formatarReais(r.totalCentavos)} vendidos</Text>
        <Text style={texto.pequeno}>
          {r.bilhetes === 1 ? '1 bilhete' : `${r.bilhetes} bilhetes`} × {formatarReais(r.valorBilheteCentavos)}
        </Text>
      </View>
      {gestor ? (
        <Botao
          titulo="Editar rifa"
          variante="link"
          onPress={() => router.push({ pathname: '/rifas/editar', params: { id: r.id } })}
        />
      ) : null}
      <Text accessibilityRole="header" style={styles.secao}>
        Vendas
      </Text>
      {vendas.isPending ? (
        <ActivityIndicator accessibilityLabel="Carregando vendas" color={cores.primaria} />
      ) : vendas.isError ? (
        <View accessibilityRole="alert">
          <Text style={texto.corpo}>Não foi possível carregar as vendas.</Text>
          <Botao titulo="Tentar de novo" variante="link" onPress={() => void vendas.refetch()} />
        </View>
      ) : vendas.data.length === 0 ? (
        <Text style={texto.pequeno}>Nenhuma venda ainda. Lance as vendas pela tela Lançar, na pessoa que vendeu.</Text>
      ) : (
        <ListaVendas vendas={vendas.data} gestor={gestor} />
      )}
    </Tela>
  );
}

type Acao = { vendaId: string; tipo: 'trocar' | 'estornar' } | null;

function ListaVendas({ vendas, gestor }: { vendas: VendaRifa[]; gestor: boolean }) {
  const [acao, setAcao] = useState<Acao>(null);
  const fechar = () => setAcao(null);
  return (
    <View>
      {vendas.map((venda) => {
        const aberta = acao?.vendaId === venda.id ? acao.tipo : null;
        const vendedor = venda.vendedorNome ?? 'Pessoa removida';
        return (
          <View key={venda.id} style={styles.venda}>
            <Text style={[styles.valor, venda.estornadaEm ? styles.riscado : null]}>
              {vendedor} · {venda.quantidade === 1 ? '1 bilhete' : `${venda.quantidade} bilhetes`} ·{' '}
              {formatarReais(venda.valorCentavos)}
            </Text>
            <Text style={texto.pequeno}>{formatarDataLocal(new Date(venda.criadoEm))}</Text>
            {venda.estornadaEm ? (
              <Text style={styles.estornada}>ESTORNADA: {venda.motivoEstorno}</Text>
            ) : (
              <Text style={texto.pequeno}>
                Crédito:{' '}
                {venda.beneficiarios
                  .map((b) => `${b.nome ?? 'Pessoa removida'} ${formatarReais(b.valorCentavos)}`)
                  .join(', ')}
              </Text>
            )}
            {!gestor || venda.estornadaEm ? null : aberta === 'trocar' ? (
              <TrocarBeneficiarios venda={venda} fechar={fechar} />
            ) : aberta === 'estornar' ? (
              <EstornarVenda vendaId={venda.id} fechar={fechar} />
            ) : (
              <View style={styles.acoes}>
                <Botao
                  titulo={`Trocar beneficiários da venda de ${vendedor}`}
                  variante="link"
                  onPress={() => setAcao({ vendaId: venda.id, tipo: 'trocar' })}
                />
                <Botao
                  titulo={`Estornar venda de ${vendedor}`}
                  variante="link"
                  onPress={() => setAcao({ vendaId: venda.id, tipo: 'estornar' })}
                />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function TrocarBeneficiarios({ venda, fechar }: { venda: VendaRifa; fechar: () => void }) {
  const trocar = useTrocarBeneficiarios();
  const [erroServidor, setErroServidor] = useState<string | null>(null);
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CamposTroca, unknown, DadosTroca>({
    resolver: zodResolver(esquemaTroca(venda.valorCentavos)),
    defaultValues: {
      partes: venda.beneficiarios.map((b) => ({
        pessoaId: b.pessoaId,
        nome: b.nome ?? 'Pessoa removida',
        valor: valorParaCampo(b.valorCentavos),
      })),
    },
  });

  async function enviar({ divisao }: DadosTroca) {
    setErroServidor(null);
    try {
      await trocar.mutateAsync({ vendaId: venda.id, divisao });
      fechar();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível trocar os beneficiários. Tente de novo.');
    }
  }

  return (
    <View style={styles.form}>
      <Controller
        control={control}
        name="partes"
        render={({ field }) => (
          <EditorDivisao
            totalCentavos={venda.valorCentavos}
            partes={field.value}
            onChange={field.onChange}
            erro={errors.partes?.message}
          />
        )}
      />
      <Text style={texto.pequeno}>
        Os créditos atuais são estornados e a nova divisão é lançada; tudo fica no histórico.
      </Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Confirmar troca" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
      <Botao titulo="Cancelar" variante="link" onPress={fechar} />
    </View>
  );
}

function EstornarVenda({ vendaId, fechar }: { vendaId: string; fechar: () => void }) {
  const estornar = useEstornarVendaRifa();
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
      await estornar.mutateAsync({ vendaId, motivo });
      fechar();
    } catch (e) {
      setErroServidor(e instanceof Error ? e.message : 'Não foi possível estornar a venda. Tente de novo.');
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
            placeholder="Ex.: bilhetes devolvidos"
          />
        )}
      />
      <Text style={texto.pequeno}>Todos os créditos desta venda são estornados; a venda fica no histórico.</Text>
      <MensagemErro texto={erroServidor} />
      <Botao titulo="Confirmar estorno" onPress={handleSubmit(enviar)} carregando={isSubmitting} />
      <Botao titulo="Cancelar" variante="link" onPress={fechar} />
    </View>
  );
}

const styles = StyleSheet.create({
  resumo: { gap: espaco.xs, padding: espaco.md, backgroundColor: cores.superficie },
  destaque: { fontSize: 18, fontWeight: '700', color: cores.texto },
  secao: { fontSize: 18, fontWeight: '700', color: cores.texto },
  venda: { gap: espaco.xs, paddingVertical: espaco.md, borderBottomWidth: 1, borderBottomColor: cores.superficie },
  valor: { fontSize: 16, fontWeight: '600', color: cores.texto },
  riscado: { textDecorationLine: 'line-through' },
  estornada: { fontSize: 14, fontWeight: '700', color: cores.erro },
  acoes: { alignItems: 'flex-start' },
  form: { gap: espaco.md },
});
