import { defineConfig } from 'vitest/config';

// Reine Node-Tests für src/geometry.ts (keine DOM-Abhängigkeiten).
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
