// Login em dois passos: e-mail → código de 6 dígitos enviado por e-mail.
// Ao confirmar o código, a sessão muda e o Stack.Protected leva para a área certa.
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Botao } from '@/components/Botao';
import { CampoTexto, MensagemErro } from '@/components/CampoTexto';
import { Tela } from '@/components/Tela';
import { espaco, texto } from '@/components/tema';
import { useSessao } from '@/data/auth';

export default function Login() {
  const { enviarCodigo, confirmarCodigo } = useSessao();
  const [etapa, setEtapa] = useState<'email' | 'codigo'>('email');
  const [email, setEmail] = useState('');
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [aguardando, setAguardando] = useState(false);

  async function pedirCodigo() {
    setAguardando(true);
    setErro(null);
    setAviso(null);
    const falha = await enviarCodigo(email);
    setAguardando(false);
    if (falha) {
      setErro(falha);
      return;
    }
    setCodigo('');
    setEtapa('codigo');
  }

  async function reenviar() {
    await pedirCodigo();
    setAviso('Enviamos um novo código.');
  }

  async function entrar() {
    setAguardando(true);
    setErro(null);
    const falha = await confirmarCodigo(email, codigo);
    setAguardando(false);
    if (falha) setErro(falha);
  }

  function trocarEmail() {
    setErro(null);
    setAviso(null);
    setEtapa('email');
  }

  return (
    <Tela>
      <View style={styles.cabecalho}>
        <Text accessibilityRole="header" style={texto.titulo}>
          Quadrilha Sanfona Branca
        </Text>
        <Text style={texto.pequeno}>Controle financeiro dos figurinos</Text>
      </View>

      {etapa === 'email' ? (
        <>
          <CampoTexto
            rotulo="E-mail"
            value={email}
            onChangeText={setEmail}
            placeholder="seu.email@gmail.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="send"
            onSubmitEditing={pedirCodigo}
          />
          <MensagemErro texto={erro} />
          <Botao titulo="Receber código" onPress={pedirCodigo} carregando={aguardando} />
          <Text style={texto.pequeno}>
            Use o e-mail cadastrado pela tesouraria. Você vai receber um código de 6 números.
          </Text>
        </>
      ) : (
        <>
          <Text style={texto.corpo}>Enviamos um código para {email.trim().toLowerCase()}.</Text>
          <CampoTexto
            rotulo="Código de 6 números"
            value={codigo}
            onChangeText={(t) => setCodigo(t.replace(/\D/g, ''))}
            placeholder="000000"
            keyboardType="number-pad"
            maxLength={6}
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="done"
            onSubmitEditing={entrar}
          />
          <MensagemErro texto={erro} />
          {aviso ? (
            <Text accessibilityLiveRegion="polite" style={texto.pequeno}>
              {aviso}
            </Text>
          ) : null}
          <Botao titulo="Entrar" onPress={entrar} carregando={aguardando} />
          <View style={styles.acoes}>
            <Botao titulo="Reenviar código" variante="link" onPress={reenviar} desabilitado={aguardando} />
            <Botao titulo="Usar outro e-mail" variante="link" onPress={trocarEmail} desabilitado={aguardando} />
          </View>
        </>
      )}
    </Tela>
  );
}

const styles = StyleSheet.create({
  cabecalho: { gap: espaco.xs, marginBottom: espaco.lg },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
