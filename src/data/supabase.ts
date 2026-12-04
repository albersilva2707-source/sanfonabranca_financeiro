// Cliente Supabase do app. Só usa a chave PUBLICÁVEL; quem protege os dados é a RLS no banco.
// Opções conforme o exemplo de React Native do @supabase/supabase-js e
// https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native
import 'react-native-url-polyfill/auto';

import { createClient } from '@supabase/supabase-js';

import { ArmazenamentoSeguro } from './armazenamentoSeguro';

// O Expo só injeta variáveis EXPO_PUBLIC_ lidas assim, por extenso.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const chavePublicavel = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !chavePublicavel) {
  throw new Error(
    'Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY no .env.local (veja .env.example).',
  );
}

export const supabase = createClient(url, chavePublicavel, {
  auth: {
    storage: new ArmazenamentoSeguro(),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
