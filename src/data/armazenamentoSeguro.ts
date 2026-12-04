// Guarda a sessão do Supabase criptografada no celular.
// O SecureStore não aceita valores acima de 2048 bytes, então cada valor é cifrado
// com AES-256 (CTR) no AsyncStorage, e a chave fica no SecureStore.
// Fonte: exemplo "React Native options with Expo SecureStore" do @supabase/supabase-js
// (node_modules/@supabase/supabase-js/dist/index.cjs) e
// https://supabase.com/docs/guides/getting-started/tutorials/with-expo-react-native
// Diferença: a chave vem de expo-crypto (embutido no Expo Go) em vez de
// react-native-get-random-values (que exige development build).
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as aesjs from 'aes-js';
import { getRandomBytes } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';

export class ArmazenamentoSeguro {
  private async cifrar(chave: string, valor: string): Promise<string> {
    const chaveAes = getRandomBytes(256 / 8);
    const cifra = new aesjs.ModeOfOperation.ctr(chaveAes, new aesjs.Counter(1));
    const cifrado = cifra.encrypt(aesjs.utils.utf8.toBytes(valor));
    await SecureStore.setItemAsync(chave, aesjs.utils.hex.fromBytes(chaveAes));
    return aesjs.utils.hex.fromBytes(cifrado);
  }

  private async decifrar(chave: string, valor: string): Promise<string | null> {
    const chaveHex = await SecureStore.getItemAsync(chave);
    if (!chaveHex) return null;
    const cifra = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(chaveHex), new aesjs.Counter(1));
    return aesjs.utils.utf8.fromBytes(cifra.decrypt(aesjs.utils.hex.toBytes(valor)));
  }

  async getItem(chave: string): Promise<string | null> {
    const cifrado = await AsyncStorage.getItem(chave);
    if (!cifrado) return null;
    return this.decifrar(chave, cifrado);
  }

  async removeItem(chave: string): Promise<void> {
    await AsyncStorage.removeItem(chave);
    await SecureStore.deleteItemAsync(chave);
  }

  async setItem(chave: string, valor: string): Promise<void> {
    const cifrado = await this.cifrar(chave, valor);
    await AsyncStorage.setItem(chave, cifrado);
  }
}
