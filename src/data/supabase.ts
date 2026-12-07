// Cliente Supabase do app. Só usa a chave PUBLICÁVEL; quem protege os dados é a RLS no banco.
// Opções conforme o exemplo de React Native do @supabase/supabase-js e
// https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native
import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';

import { conferirConfiguracao } from '@/lib/configuracao';

import { ArmazenamentoSeguro } from './armazenamentoSeguro';

// O Expo só injeta variáveis EXPO_PUBLIC_ lidas assim, por extenso.
const { url, chave: chavePublicavel } = conferirConfiguracao(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
);

export const supabase = createClient(url, chavePublicavel, {
  auth: {
    storage: new ArmazenamentoSeguro(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
