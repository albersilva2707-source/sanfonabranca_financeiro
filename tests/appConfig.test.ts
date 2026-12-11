import appJson from '../app.json';

// Com web.output "server", o build Android no EAS também exporta um servidor web e roda o
// código do app no Node.js: o Supabase lê a sessão do AsyncStorage, que na web usa `window`,
// e o build falha com "ReferenceError: window is not defined" (build 2845d5f7, 11/12/2026).
// O app é só Android e não tem rotas de API, então fica o padrão ("single").
// Fonte: https://docs.expo.dev/router/reference/api-routes/
describe('app.json', () => {
  it('não usa web.output "server"', () => {
    const web = appJson.expo.web as { output?: string };
    expect(web.output ?? 'single').not.toBe('server');
  });
});
