// Testes de integração: rodam contra o Supabase local (npx supabase start).
// npm run test:integracao
module.exports = {
  preset: 'jest-expo/node',
  roots: ['<rootDir>/tests/integracao'],
  moduleNameMapper: { '^@/(.*)$': '<rootDir>/src/$1' },
  testTimeout: 30000,
};