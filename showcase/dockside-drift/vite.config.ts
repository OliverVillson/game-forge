import { defineConfig } from 'vite';

// Relative base so the built game works from any folder (itch.io, Tauri, file server).
export default defineConfig({
  base: './',
  // fs.strict off: game folders share the kit's node_modules through a symlink.
  server: { port: Number(process.env.PORT ?? 5173), strictPort: false, host: '127.0.0.1', fs: { strict: false } },
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts', 'examples/**/*.test.ts'] },
} as any);
