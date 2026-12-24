import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // No GitHub Pages o jogo vive em /We-Need-War/: com caminhos relativos, o mesmo build serve em qualquer sítio.
  base: './',
  server: { host: true, allowedHosts: true },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
