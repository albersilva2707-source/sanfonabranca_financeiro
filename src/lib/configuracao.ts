// Confere a configuração do Supabase que vai DENTRO do app. Tudo que é EXPO_PUBLIC_ fica
// legível para quem instala o APK, então aqui só pode entrar a chave publicável (ou a anon
// antiga). A chave secreta / service_role ignora a RLS: se ela aparecer, o app nem abre.

function papelDoJwt(chave: string): string | null {
  const partes = chave.split('.');
  if (partes.length !== 3) return null;
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(base64)) as { role?: string }).role ?? null;
  } catch {
    return null;
  }
}

export function conferirConfiguracao(
  url: string | undefined,
  chave: string | undefined,
): { url: string; chave: string } {
  if (!url || !chave) {
    throw new Error(
      'Configure EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (veja .env.example e o README).',
    );
  }
  if (chave.startsWith('sb_secret_') || papelDoJwt(chave) === 'service_role') {
    throw new Error('A chave do Supabase no app é a secreta. Use a chave publicável (sb_publishable_...).');
  }
  return { url, chave };
}
