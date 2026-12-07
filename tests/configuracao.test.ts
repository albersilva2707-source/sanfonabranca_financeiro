import { conferirConfiguracao } from '@/lib/configuracao';

// JWT de exemplo (só o payload importa): {"role":"service_role"} e {"role":"anon"}
const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role }))}.assinatura`;

describe('conferirConfiguracao', () => {
  it('aceita a URL e a chave publicável', () => {
    expect(conferirConfiguracao('https://abc.supabase.co', 'sb_publishable_xyz')).toEqual({
      url: 'https://abc.supabase.co',
      chave: 'sb_publishable_xyz',
    });
  });

  it('aceita a chave anon antiga (JWT)', () => {
    expect(conferirConfiguracao('https://abc.supabase.co', jwt('anon')).chave).toBe(jwt('anon'));
  });

  it('recusa quando falta alguma variável', () => {
    expect(() => conferirConfiguracao(undefined, 'sb_publishable_xyz')).toThrow(/EXPO_PUBLIC_SUPABASE_URL/);
    expect(() => conferirConfiguracao('https://abc.supabase.co', '')).toThrow(/EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
  });

  it('recusa a chave secreta, para ela nunca ir dentro do app', () => {
    expect(() => conferirConfiguracao('https://abc.supabase.co', 'sb_secret_xyz')).toThrow(/secreta/);
    expect(() => conferirConfiguracao('https://abc.supabase.co', jwt('service_role'))).toThrow(/secreta/);
  });
});
