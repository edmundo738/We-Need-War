import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: { host: true, allowedHosts: true },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
