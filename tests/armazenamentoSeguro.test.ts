import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { ArmazenamentoSeguro } from '@/data/armazenamentoSeguro';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-secure-store', () => {
  const cofre = new Map<string, string>();
  return {
    setItemAsync: jest.fn(async (k: string, v: string) => void cofre.set(k, v)),
    getItemAsync: jest.fn(async (k: string) => cofre.get(k) ?? null),
    deleteItemAsync: jest.fn(async (k: string) => void cofre.delete(k)),
  };
});

jest.mock('expo-crypto', () => ({
  getRandomBytes: (n: number) => new Uint8Array(require('node:crypto').randomBytes(n)),
}));

const SESSAO = '{"access_token":"abc.def.ghi","refresh_token":"segredo-123"}';

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('devolve o mesmo valor que foi guardado', async () => {
  const armazenamento = new ArmazenamentoSeguro();
  await armazenamento.setItem('sb-auth-token', SESSAO);
  expect(await armazenamento.getItem('sb-auth-token')).toBe(SESSAO);
});

it('não deixa a sessão legível no AsyncStorage', async () => {
  await new ArmazenamentoSeguro().setItem('sb-auth-token', SESSAO);
  const bruto = await AsyncStorage.getItem('sb-auth-token');
  expect(bruto).not.toBeNull();
  expect(bruto).not.toContain('segredo-123');
});

it('ao sair, apaga o valor cifrado e a chave', async () => {
  const armazenamento = new ArmazenamentoSeguro();
  await armazenamento.setItem('sb-auth-token', SESSAO);
  await armazenamento.removeItem('sb-auth-token');
  expect(await AsyncStorage.getItem('sb-auth-token')).toBeNull();
  expect(await SecureStore.getItemAsync('sb-auth-token')).toBeNull();
  expect(await armazenamento.getItem('sb-auth-token')).toBeNull();
});

it('sem a chave no SecureStore, não devolve nada', async () => {
  const armazenamento = new ArmazenamentoSeguro();
  await armazenamento.setItem('sb-auth-token', SESSAO);
  await SecureStore.deleteItemAsync('sb-auth-token');
  expect(await armazenamento.getItem('sb-auth-token')).toBeNull();
});
