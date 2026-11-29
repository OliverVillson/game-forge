import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['pixel-mcp/test/**/*.test.ts', 'forge/test/**/*.test.ts'] } });
